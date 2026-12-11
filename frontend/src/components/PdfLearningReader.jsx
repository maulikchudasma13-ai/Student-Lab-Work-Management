import { useCallback, useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import api from "../api/axios";
import { MotionModal } from "./MotionPrimitives";
import { formatHMS, sendKeepaliveSessionEnd } from "../utils/learningTime";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const HEARTBEAT_INTERVAL_MS = 10_000;
const INACTIVITY_TIMEOUT_MS = 60_000;
const MAX_CACHED_PDFS = 5;
const pdfByteCache = new Map();

const clearPdfByteCache = () => {
  pdfByteCache.clear();
};

if (typeof window !== "undefined") {
  window.addEventListener("slwm:unauthorized", clearPdfByteCache);
}

const getCachedPdfBytes = (cacheKey) => {
  const cached = pdfByteCache.get(cacheKey);
  if (!cached) return null;
  pdfByteCache.delete(cacheKey);
  pdfByteCache.set(cacheKey, cached);
  return cached;
};

const setCachedPdfBytes = (cacheKey, bytes) => {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) return;
  if (pdfByteCache.has(cacheKey)) {
    pdfByteCache.delete(cacheKey);
  } else if (pdfByteCache.size >= MAX_CACHED_PDFS) {
    const oldestKey = pdfByteCache.keys().next().value;
    if (oldestKey !== undefined) {
      pdfByteCache.delete(oldestKey);
    }
  }
  pdfByteCache.set(cacheKey, bytes);
};

const extractStreamErrorMessage = (err) => {
  const raw = err?.response?.data;
  if (raw instanceof ArrayBuffer) {
    try {
      const text = new TextDecoder("utf-8").decode(new Uint8Array(raw));
      const parsed = JSON.parse(text);
      if (parsed?.message) return parsed.message;
    } catch {
      // Ignore parse failures and fall back to generic error message
    }
  }
  if (typeof raw?.message === "string" && raw.message) {
    return raw.message;
  }
  return "Failed to load PDF document securely.";
};

/**
 * Auth-guarded interactive PDF viewer powered by pdfjs-dist canvas rendering.
 * Never exposes unrestricted storage URLs; validates active reading sessions on server.
 */
const PdfLearningReader = ({
  open,
  onClose,
  syllabusId,
  moduleData,
  material,
  onStatsUpdated,
}) => {
  const moduleId = moduleData?._id || "";
  const materialId = material?._id || "";

  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const canvasWrapRef = useRef(null);
  const renderTaskRef = useRef(null);
  const pdfDocRef = useRef(null);
  const loadingTaskRef = useRef(null);

  const sessionTokenRef = useRef("");
  const currentPageRef = useRef(1);
  const totalPagesRef = useRef(1);
  const pauseReasonRef = useRef("loading");
  const isMountedRef = useRef(false);
  const initialSnapshotRef = useRef({ moduleData, material });

  useEffect(() => {
    initialSnapshotRef.current = { moduleData, material };
  }, [moduleData, material]);

  const [pdfDoc, setPdfDoc] = useState(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(null);
  const [pdfError, setPdfError] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(material?.pageCount || 1);
  const [pageInput, setPageInput] = useState("1");
  const [zoom, setZoom] = useState(1);
  const [fitToWidth, setFitToWidth] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [lastSavedPage, setLastSavedPage] = useState(
    material?.lastViewedPage || 1
  );
  const [pagesViewed, setPagesViewed] = useState(material?.pagesViewed || []);
  const [materialSeconds, setMaterialSeconds] = useState(
    material?.activeReadingSeconds || 0
  );
  const [moduleSeconds, setModuleSeconds] = useState(
    moduleData?.activeReadingSeconds || 0
  );
  const [matRemainingSeconds, setMatRemainingSeconds] = useState(
    material?.remainingRequiredSeconds || 0
  );
  const [modRemainingSeconds, setModRemainingSeconds] = useState(
    moduleData?.remainingRequiredSeconds || 0
  );
  const [pauseReason, setPauseReasonState] = useState("loading");
  const [renderingPage, setRenderingPage] = useState(false);

  const setPauseReason = useCallback((nextReason) => {
    pauseReasonRef.current = nextReason;
    if (isMountedRef.current) {
      setPauseReasonState(nextReason);
    }
  }, []);

  const applyServerMetrics = useCallback((data) => {
    if (!isMountedRef.current || !data) return;
    if (typeof data.materialActiveSeconds === "number") {
      setMaterialSeconds(data.materialActiveSeconds);
    }
    if (typeof data.moduleActiveSeconds === "number") {
      setModuleSeconds(data.moduleActiveSeconds);
    }
    if (typeof data.materialRemainingSeconds === "number") {
      setMatRemainingSeconds(data.materialRemainingSeconds);
    }
    if (typeof data.moduleRemainingSeconds === "number") {
      setModRemainingSeconds(data.moduleRemainingSeconds);
    }
    if (typeof data.lastViewedPage === "number") {
      setLastSavedPage(data.lastViewedPage);
    }
    if (Array.isArray(data.pagesViewed)) {
      setPagesViewed(data.pagesViewed);
    }
  }, []);

  const endCurrentSession = useCallback(async (reason = "paused", useKeepalive = false) => {
    const token = sessionTokenRef.current;
    if (!token) return;
    sessionTokenRef.current = "";

    const payload = {
      page: currentPageRef.current,
      totalPages: totalPagesRef.current,
      reason,
    };

    if (useKeepalive) {
      sendKeepaliveSessionEnd(token, payload);
      return;
    }

    try {
      const res = await api.post(
        `/learning/sessions/${encodeURIComponent(token)}/end`,
        payload
      );
      applyServerMetrics(res.data);
    } catch {
      // session already settled or closed
    }
  }, [applyServerMetrics]);

  const startActiveSession = useCallback(
    async (pageNumber) => {
      if (!syllabusId || !moduleId || !materialId) return;
      if (document.visibilityState === "hidden") {
        setPauseReason("tab_hidden");
        return;
      }

      try {
        const res = await api.post("/learning/sessions/start", {
          syllabusId,
          moduleId,
          materialId,
          page: pageNumber || currentPageRef.current,
        });
        if (!isMountedRef.current) {
          if (res.data?.sessionToken) {
            sendKeepaliveSessionEnd(res.data.sessionToken, {
              page: currentPageRef.current,
              totalPages: totalPagesRef.current,
              reason: "paused",
            });
          }
          return;
        }
        sessionTokenRef.current = res.data.sessionToken || "";
        applyServerMetrics({
          materialActiveSeconds: res.data.materialActiveSeconds,
          moduleActiveSeconds: res.data.moduleActiveSeconds,
          lastViewedPage: res.data.lastViewedPage,
          pagesViewed: res.data.pagesViewed,
        });
        setPauseReason(null);
      } catch (err) {
        setPdfError(
          err.response?.data?.message || "Unable to start reading session."
        );
        setPauseReason("error");
      }
    },
    [syllabusId, moduleId, materialId, applyServerMetrics, setPauseReason]
  );

  const startActiveSessionRef = useRef(startActiveSession);
  const endCurrentSessionRef = useRef(endCurrentSession);

  useEffect(() => {
    initialSnapshotRef.current = { moduleData, material };
    startActiveSessionRef.current = startActiveSession;
    endCurrentSessionRef.current = endCurrentSession;
  }, [moduleData, material, startActiveSession, endCurrentSession]);

  const sendHeartbeat = useCallback(
    async (pageOverride = null) => {
      const token = sessionTokenRef.current;
      if (!token || pauseReasonRef.current) return;

      const targetPage = pageOverride ?? currentPageRef.current;
      try {
        const res = await api.post(
          `/learning/sessions/${encodeURIComponent(token)}/heartbeat`,
          {
            page: targetPage,
            totalPages: totalPagesRef.current,
          }
        );
        applyServerMetrics(res.data);
      } catch (err) {
        if (err.response?.status === 409) {
          sessionTokenRef.current = "";
          setPauseReason("paused_remote");
        }
      }
    },
    [applyServerMetrics, setPauseReason]
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Load PDF bytes cleanly through auth-guarded API stream & start first session
  useEffect(() => {
    if (!open || !syllabusId || !moduleId || !materialId) {
      return undefined;
    }

    let cancelled = false;
    const { moduleData: modSnap, material: matSnap } = initialSnapshotRef.current;

    const initReader = async () => {
      const cacheKey = `${syllabusId}:${moduleId}:${materialId}`;
      const cachedBytes = getCachedPdfBytes(cacheKey);

      setLoadingPdf(true);
      setDownloadProgress(cachedBytes ? 100 : null);
      setPdfError("");
      setPauseReason("loading");
      setMaterialSeconds(matSnap?.activeReadingSeconds || 0);
      setModuleSeconds(modSnap?.activeReadingSeconds || 0);
      setMatRemainingSeconds(matSnap?.remainingRequiredSeconds || 0);
      setModRemainingSeconds(modSnap?.remainingRequiredSeconds || 0);
      setPagesViewed(matSnap?.pagesViewed || []);

      const resumeTarget = Math.max(1, Number(matSnap?.lastViewedPage) || 1);
      setLastSavedPage(resumeTarget);
      currentPageRef.current = resumeTarget;
      setCurrentPage(resumeTarget);
      setPageInput(String(resumeTarget));
      setFitToWidth(true);

      try {
        let pdfBytes = cachedBytes;
        if (!pdfBytes) {
          const res = await api.get(
            `/learning/syllabi/${syllabusId}/modules/${moduleId}/materials/${materialId}/stream`,
            {
              responseType: "arraybuffer",
              onDownloadProgress: (progressEvent) => {
                if (cancelled) return;
                if (progressEvent.total && progressEvent.total > 0) {
                  const pct = Math.min(
                    100,
                    Math.round((progressEvent.loaded * 100) / progressEvent.total)
                  );
                  setDownloadProgress(pct);
                }
              },
            }
          );
          if (cancelled) return;
          pdfBytes = new Uint8Array(res.data);
          setCachedPdfBytes(cacheKey, pdfBytes);
        }

        // Copy bytes before transferring to the PDF.js worker so the cached buffer stays intact.
        const loadingTask = pdfjsLib.getDocument({
          data: new Uint8Array(pdfBytes),
          useSystemFonts: true,
          isEvalSupported: false,
        });
        loadingTaskRef.current = loadingTask;
        const loadedDoc = await loadingTask.promise;
        if (cancelled) {
          if (typeof loadingTask.destroy === "function") {
            Promise.resolve(loadingTask.destroy()).catch(() => {});
          }
          loadingTaskRef.current = null;
          return;
        }

        pdfDocRef.current = loadedDoc;
        const numPages = Math.max(1, loadedDoc.numPages || 1);
        totalPagesRef.current = numPages;
        setTotalPages(numPages);

        const clampedPage = Math.min(numPages, resumeTarget);
        currentPageRef.current = clampedPage;
        setCurrentPage(clampedPage);
        setPageInput(String(clampedPage));
        setPdfDoc(loadedDoc);
        setLoadingPdf(false);
        setDownloadProgress(null);

        await startActiveSessionRef.current(clampedPage);
      } catch (err) {
        if (!cancelled) {
          setPdfError(extractStreamErrorMessage(err));
          setPauseReason("error");
          setLoadingPdf(false);
          setDownloadProgress(null);
        }
      }
    };

    initReader();

    return () => {
      cancelled = true;
      endCurrentSessionRef.current("paused", true);
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }
      if (pdfDocRef.current) {
        if (typeof pdfDocRef.current.cleanup === "function") {
          try {
            pdfDocRef.current.cleanup();
          } catch {
            // ignore
          }
        }
        if (typeof pdfDocRef.current.destroy === "function") {
          Promise.resolve(pdfDocRef.current.destroy()).catch(() => {});
        }
        pdfDocRef.current = null;
      }
      if (loadingTaskRef.current) {
        if (typeof loadingTaskRef.current.destroy === "function") {
          Promise.resolve(loadingTaskRef.current.destroy()).catch(() => {});
        }
        loadingTaskRef.current = null;
      }
      setPdfDoc(null);
    };
  }, [open, syllabusId, moduleId, materialId, setPauseReason]);

  // Keep fit-to-width responsive immediately on stage/viewport/fullscreen resizes
  useEffect(() => {
    if (!open || loadingPdf || !pdfDoc || !fitToWidth || !stageRef.current) {
      return undefined;
    }

    let rafId = null;
    const recalcFitScale = async () => {
      if (!stageRef.current || !pdfDocRef.current) return;
      try {
        const pageObj = await pdfDocRef.current.getPage(currentPageRef.current);
        const naturalViewport = pageObj.getViewport({ scale: 1 });
        const stagePadding = window.innerWidth <= 600 ? 14 : 34;
        const availableWidth = Math.max(180, stageRef.current.clientWidth - stagePadding);
        const nextScale = Math.min(
          1.65,
          Math.max(0.3, Number((availableWidth / naturalViewport.width).toFixed(2)))
        );
        setZoom((prev) => (Math.abs(nextScale - prev) >= 0.02 ? nextScale : prev));
      } catch {
        // ignore if doc closed during resize
      }
    };

    const scheduleRecalc = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(recalcFitScale);
    };

    let resizeObserver = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(scheduleRecalc);
      resizeObserver.observe(stageRef.current);
    }
    window.addEventListener("resize", scheduleRecalc, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener("resize", scheduleRecalc);
    };
  }, [open, loadingPdf, pdfDoc, fitToWidth, isFullscreen]);

  // Render active page on HTML5 canvas with fit-to-stage width and zero height collapse
  useEffect(() => {
    if (!open || loadingPdf || !pdfDoc || !canvasRef.current) return undefined;

    let cancelled = false;
    const renderPage = async () => {
      setRenderingPage(true);
      try {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // ignore cancelled task
          }
          renderTaskRef.current = null;
        }

        const pageObj = await pdfDoc.getPage(currentPage);
        if (cancelled || !canvasRef.current) return;

        let effectiveScale = zoom;
        if (fitToWidth && stageRef.current) {
          const naturalViewport = pageObj.getViewport({ scale: 1 });
          const stagePadding = window.innerWidth <= 600 ? 14 : 34;
          const availableWidth = Math.max(180, stageRef.current.clientWidth - stagePadding);
          effectiveScale = Math.min(
            1.65,
            Math.max(0.3, Number((availableWidth / naturalViewport.width).toFixed(2)))
          );
          if (Math.abs(effectiveScale - zoom) >= 0.02) {
            setZoom(effectiveScale);
            return;
          }
        }

        const baseViewport = pageObj.getViewport({ scale: effectiveScale });
        const outputScale = Math.min(window.devicePixelRatio || 1, 2);
        const canvas = canvasRef.current;
        const context = canvas.getContext("2d");

        const cssWidth = Math.floor(baseViewport.width);
        const cssHeight = Math.floor(baseViewport.height);
        if (canvasWrapRef.current) {
          canvasWrapRef.current.style.minHeight = `${cssHeight}px`;
        }

        canvas.width = Math.floor(baseViewport.width * outputScale);
        canvas.height = Math.floor(baseViewport.height * outputScale);
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;

        const renderContext = {
          canvasContext: context,
          transform:
            outputScale !== 1
              ? [outputScale, 0, 0, outputScale, 0, 0]
              : undefined,
          viewport: baseViewport,
        };

        const task = pageObj.render(renderContext);
        renderTaskRef.current = task;
        await task.promise;
      } catch (err) {
        if (err?.name !== "RenderingCancelledException" && !cancelled) {
          setPdfError("Could not render this PDF page.");
        }
      } finally {
        if (!cancelled) {
          setRenderingPage(false);
        }
      }
    };

    renderPage();

    return () => {
      cancelled = true;
    };
  }, [open, loadingPdf, pdfDoc, currentPage, zoom, fitToWidth, isFullscreen]);

  // 1s UI active timer tick & 10s backend validated heartbeat
  useEffect(() => {
    if (!open || loadingPdf || pdfError) return undefined;

    const tickId = window.setInterval(() => {
      if (
        !pauseReasonRef.current &&
        sessionTokenRef.current &&
        document.visibilityState === "visible"
      ) {
        setMaterialSeconds((s) => s + 1);
        setModuleSeconds((s) => s + 1);
        setMatRemainingSeconds((r) => (r > 0 ? r - 1 : 0));
        setModRemainingSeconds((r) => (r > 0 ? r - 1 : 0));
      }
    }, 1000);

    const heartbeatId = window.setInterval(() => {
      if (
        !pauseReasonRef.current &&
        sessionTokenRef.current &&
        document.visibilityState === "visible"
      ) {
        sendHeartbeat();
      }
    }, HEARTBEAT_INTERVAL_MS);

    return () => {
      window.clearInterval(tickId);
      window.clearInterval(heartbeatId);
    };
  }, [open, loadingPdf, pdfError, sendHeartbeat]);

  // Tab visibility, unload, and inactivity timeout protection
  useEffect(() => {
    if (!open || loadingPdf || pdfError) return undefined;

    let idleTimer = null;

    const resetInactivityTimer = () => {
      if (idleTimer) {
        window.clearTimeout(idleTimer);
      }
      if (pauseReasonRef.current || !sessionTokenRef.current) return;

      idleTimer = window.setTimeout(async () => {
        if (!pauseReasonRef.current && sessionTokenRef.current) {
          setPauseReason("idle_timeout");
          await endCurrentSession("idle_timeout", false);
        }
      }, INACTIVITY_TIMEOUT_MS);
    };

    const handleActivity = () => {
      if (
        pauseReasonRef.current === "idle_timeout" &&
        document.visibilityState === "visible"
      ) {
        startActiveSession(currentPageRef.current);
      } else {
        resetInactivityTimer();
      }
    };

    const handleVisibilityChange = async () => {
      if (document.visibilityState === "hidden") {
        if (idleTimer) window.clearTimeout(idleTimer);
        if (!pauseReasonRef.current && sessionTokenRef.current) {
          setPauseReason("tab_hidden");
          await endCurrentSession("paused", false);
        }
      } else if (
        document.visibilityState === "visible" &&
        pauseReasonRef.current === "tab_hidden"
      ) {
        await startActiveSession(currentPageRef.current);
      }
    };

    const handlePageHide = () => {
      endCurrentSession("paused", true);
    };

    resetInactivityTimer();
    const activityEvents = [
      "mousemove",
      "mousedown",
      "keydown",
      "wheel",
      "touchstart",
    ];
    activityEvents.forEach((evt) =>
      window.addEventListener(evt, handleActivity, { passive: true })
    );
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", handlePageHide);

    return () => {
      if (idleTimer) window.clearTimeout(idleTimer);
      activityEvents.forEach((evt) =>
        window.removeEventListener(evt, handleActivity)
      );
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeunload", handlePageHide);
    };
  }, [
    open,
    loadingPdf,
    pdfError,
    endCurrentSession,
    startActiveSession,
    setPauseReason,
  ]);

  const navigateToPage = async (nextPageRaw) => {
    const clamped = Math.min(totalPages, Math.max(1, nextPageRaw));
    currentPageRef.current = clamped;
    setCurrentPage(clamped);
    setPageInput(String(clamped));
    setPagesViewed((prev) =>
      prev.includes(clamped) ? prev : [...prev, clamped].sort((a, b) => a - b)
    );

    if (pauseReasonRef.current === "idle_timeout") {
      await startActiveSession(clamped);
    } else if (!pauseReasonRef.current && sessionTokenRef.current) {
      await sendHeartbeat(clamped);
    }
  };

  const handleToggleManualPause = async () => {
    if (pauseReason === "manual" || pauseReason === "idle_timeout" || pauseReason === "paused_remote") {
      await startActiveSession(currentPageRef.current);
    } else if (!pauseReason) {
      setPauseReason("manual");
      await endCurrentSession("paused", false);
    }
  };

  const handleClose = async () => {
    setIsFullscreen(false);
    await endCurrentSession("paused", false);
    if (onStatsUpdated) {
      await onStatsUpdated();
    }
    onClose();
  };

  if (!material) return null;

  const maxRequiredRemaining = Math.max(matRemainingSeconds, modRemainingSeconds);
  const hasMinRequirement =
    (Number(material.minReadingMinutes) || 0) > 0 ||
    (Number(moduleData?.minReadingMinutes) || 0) > 0;

  return (
    <MotionModal
      open={open}
      onClose={handleClose}
      maxWidthClass={`slwm-pdf-reader-modal${isFullscreen ? " is-fullscreen" : ""}`}
      ariaLabel={`PDF Reader: ${material.title}`}
    >
      <div className="slwm-pdf-reader-shell">
        <div className="slwm-pdf-reader-header">
          <div className="slwm-pdf-reader-title-block">
            <div className="slwm-pdf-title-row">
              <FileText size={19} aria-hidden="true" />
              <h2>{material.title}</h2>
            </div>
            <p>
              Module {moduleData?.order || 1}: {moduleData?.title || "Learning Material"} ·{" "}
              Page <strong>{currentPage}</strong> / <strong>{totalPages}</strong> · Last Saved: Page{" "}
              <strong>{lastSavedPage}</strong>
            </p>
          </div>

          <div className="slwm-pdf-reader-metrics">
            <div className="slwm-reading-timer-pill" aria-live="off">
              <Clock3 size={15} aria-hidden="true" />
              <span>Reading Time: {formatHMS(materialSeconds)}</span>
            </div>

            {pauseReason === null ? (
              <span className="status-badge reviewed">Tracking Active</span>
            ) : pauseReason === "tab_hidden" ? (
              <span className="status-badge pending">Paused (Tab Hidden)</span>
            ) : pauseReason === "idle_timeout" ? (
              <span className="status-badge pending">Paused (Inactive)</span>
            ) : pauseReason === "manual" || pauseReason === "paused_remote" ? (
              <span className="status-badge pending">Timer Paused</span>
            ) : (
              <span className="status-badge">Preparing...</span>
            )}

            <button
              type="button"
              className="modal-close"
              onClick={handleClose}
              aria-label="Close PDF reader"
              title="Close PDF Reader"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* MINIMUM DURATION & PAUSE BANNER */}
        <div className="slwm-pdf-status-strip">
          <div className="slwm-pdf-status-meta">
            <span>
              Module Active Time: <strong>{formatHMS(moduleSeconds)}</strong>
            </span>
            <span>
              Pages Viewed: <strong>{pagesViewed.length}</strong> /{" "}
              <strong>{totalPages}</strong>
            </span>
            {hasMinRequirement ? (
              maxRequiredRemaining > 0 ? (
                <span style={{ color: "var(--color-warning-text)" }}>
                  Required Remaining:{" "}
                  <strong>{formatHMS(maxRequiredRemaining)}</strong>
                </span>
              ) : (
                <span
                  style={{
                    color: "var(--color-success-text)",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <strong>Minimum reading requirement met</strong>
                </span>
              )
            ) : (
              <span className="slwm-pdf-optional-note">
                No minimum reading duration required
              </span>
            )}
          </div>

          <div className="slwm-pdf-toolbar-actions">
            {lastSavedPage !== currentPage && lastSavedPage >= 1 && (
              <button
                type="button"
                className="view-button"
                onClick={() => navigateToPage(lastSavedPage)}
              >
                <Bookmark size={14} aria-hidden="true" />
                <span>Resume Page {lastSavedPage}</span>
              </button>
            )}
            <button
              type="button"
              className={pauseReason ? "edit-button" : "cancel-button"}
              onClick={handleToggleManualPause}
              disabled={loadingPdf || Boolean(pdfError)}
            >
              {pauseReason ? (
                <>
                  <Play size={14} aria-hidden="true" />
                  <span>Resume Reading</span>
                </>
              ) : (
                <>
                  <Pause size={14} aria-hidden="true" />
                  <span>Pause Timer</span>
                </>
              )}
            </button>
          </div>
        </div>

        {pauseReason === "idle_timeout" && (
          <div className="dashboard-warning" role="status" style={{ marginBottom: 10 }}>
            Reading timer paused due to 60 seconds of inactivity. Move your mouse,
            turn a page, or click <strong>Resume Reading</strong> to continue tracking.
          </div>
        )}

        {/* PAGE NAVIGATION & ZOOM CONTROLS */}
        <div className="slwm-pdf-controls-bar">
          <div className="slwm-pdf-page-controls">
            <button
              type="button"
              className="cancel-button"
              onClick={() => navigateToPage(currentPage - 1)}
              disabled={loadingPdf || currentPage <= 1}
              aria-label="Previous PDF page"
            >
              <ChevronLeft size={15} aria-hidden="true" />
              <span>Prev</span>
            </button>

            <form
              className="slwm-pdf-jump-form"
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = Number.parseInt(pageInput, 10);
                if (Number.isInteger(parsed)) {
                  navigateToPage(parsed);
                } else {
                  setPageInput(String(currentPage));
                }
              }}
            >
              <label htmlFor="slwm-pdf-page-input" className="sr-only">
                Page number
              </label>
              <input
                id="slwm-pdf-page-input"
                type="number"
                min={1}
                max={totalPages}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                disabled={loadingPdf || Boolean(pdfError)}
              />
              <span>/ {totalPages}</span>
            </form>

            <button
              type="button"
              className="cancel-button"
              onClick={() => navigateToPage(currentPage + 1)}
              disabled={loadingPdf || currentPage >= totalPages}
              aria-label="Next PDF page"
            >
              <span>Next</span>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>

          <div className="slwm-pdf-zoom-controls">
            <button
              type="button"
              className="cancel-button"
              onClick={() => {
                setFitToWidth(false);
                setZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))));
              }}
              disabled={loadingPdf || zoom <= 0.45}
              aria-label="Zoom out"
              title="Zoom out"
            >
              <ZoomOut size={15} aria-hidden="true" />
            </button>
            <span>{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className="cancel-button"
              onClick={() => {
                setFitToWidth(false);
                setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))));
              }}
              disabled={loadingPdf || zoom >= 2.2}
              aria-label="Zoom in"
              title="Zoom in"
            >
              <ZoomIn size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={fitToWidth ? "view-button" : "cancel-button"}
              onClick={() => setFitToWidth(true)}
              disabled={loadingPdf}
              aria-label="Fit PDF width to screen"
              title="Fit PDF width to screen"
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Fit</span>
            </button>
            <button
              type="button"
              className="cancel-button"
              onClick={() => setIsFullscreen((prev) => !prev)}
              disabled={loadingPdf}
              aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen PDF view"}
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen PDF view"}
            >
              {isFullscreen ? (
                <Minimize2 size={15} aria-hidden="true" />
              ) : (
                <Maximize2 size={15} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* SECURE CANVAS RENDER STAGE */}
        <div
          ref={stageRef}
          className="slwm-pdf-canvas-stage"
          data-lenis-prevent
        >
          {loadingPdf ? (
            <div className="slwm-pdf-loader-box">
              <LoaderCircle
                size={26}
                className="working-icon-animation"
                aria-hidden="true"
              />
              <p>
                Loading secure PDF document
                {typeof downloadProgress === "number" ? ` (${downloadProgress}%)` : "..."}
              </p>
            </div>
          ) : pdfError ? (
            <div className="slwm-pdf-error-box" role="alert">
              <AlertCircle size={24} aria-hidden="true" />
              <p>{pdfError}</p>
            </div>
          ) : (
            <div ref={canvasWrapRef} className="slwm-pdf-canvas-wrap">
              {renderingPage && (
                <div className="slwm-pdf-rendering-tag">Rendering page...</div>
              )}
              <canvas
                ref={canvasRef}
                aria-label={`${material.title} page ${currentPage} of ${totalPages}`}
              />
            </div>
          )}
        </div>
      </div>
    </MotionModal>
  );
};

export default PdfLearningReader;
