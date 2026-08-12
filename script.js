const video = document.getElementById('scrollVideo');
const overlay = document.getElementById('endOverlay');
const scrollIndicator = document.querySelector('.scroll-indicator');
const aviLink = document.getElementById('aviLink');

let videoDuration = 0;
let isVideoReady = false;
let isSeeking = false;

// Scroll speed factor - higher = slower video playback (more scroll distance per second of video)
const SCROLL_SPEED_FACTOR = 50;

// Inertia settings
const INERTIA_FRICTION = 0.95;    // How fast it slows down (0.9-0.99, lower = stops faster)
const INERTIA_MIN_VELOCITY = 0.001; // Minimum velocity to keep animating

// Motion blur settings (CSS filter-based)
// Blur is gated on actual scroll SPEED (px/sec) so only fast scrolling blurs.
const MOTION_BLUR_MAX = 40;            // Max blur in pixels
const BLUR_SPEED_THRESHOLD = 1500;     // px/sec below this = NO blur (slow/small scrolls stay sharp)
const BLUR_SPEED_MAX = 8000;           // px/sec at which blur reaches MOTION_BLUR_MAX

// Glow effect settings (tied to same speed threshold as blur)
const GLOW_MAX_SPREAD = 60;            // Max box-shadow spread in pixels
const GLOW_MAX_OPACITY = 0.6;          // Max glow opacity (0-1)
const GLOW_COLOR = '#ffffff';          // Glow color (hex)

// Replace this with your actual redirect URL
const REDIRECT_URL = 'https://your-link-here.com';

aviLink.href = REDIRECT_URL;

// State for inertia
let currentProgress = 0;
let targetProgress = 0;
let velocity = 0;
let lastScrollY = 0;
let lastScrollTime = 0;
let isUserScrolling = false;
let scrollTimeout = null;

function setDocumentHeight() {
    const requiredHeightVh = videoDuration * SCROLL_SPEED_FACTOR;
    document.body.style.minHeight = `${requiredHeightVh}vh`;
}

function applyMotionBlur() {
    // Convert the per-frame velocity (progress/frame) into real scroll SPEED (px/sec).
    // velocity is progress-per-frame at ~60fps, so per-second progress = velocity * (1000/16.67).
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const speedPxPerSec = docHeight > 0 ? Math.abs(velocity) * docHeight * (1000 / 16.67) : 0;

    // Blur only ramps in above a speed threshold, then scales up to max as speed increases.
    let blurPx = 0;
    let glowIntensity = 0; // 0 to 1
    if (speedPxPerSec > BLUR_SPEED_THRESHOLD) {
        const range = BLUR_SPEED_MAX - BLUR_SPEED_THRESHOLD;
        const t = Math.min(1, (speedPxPerSec - BLUR_SPEED_THRESHOLD) / range);
        blurPx = t * t * MOTION_BLUR_MAX; // ease-in so slow scrolls stay sharp
        glowIntensity = t * t; // same curve for glow
    }

    if (blurPx > 0.5) {
        video.style.filter = `blur(${blurPx}px)`;
        // Add slight scale to enhance motion feel
        const scale = 1 + Math.min(0.002, blurPx * 0.0005);
        video.style.transform = `scale(${scale})`;

        // Add glow effect using box-shadow
        const spread = glowIntensity * GLOW_MAX_SPREAD;
        const opacity = glowIntensity * GLOW_MAX_OPACITY;
        const alphaHex = Math.round(opacity * 255).toString(16).padStart(2, '0');
        video.style.boxShadow = `0 0 ${spread}px ${spread * 0.3}px ${GLOW_COLOR}${alphaHex}`;
    } else {
        video.style.filter = 'none';
        video.style.transform = 'scale(1)';
        video.style.boxShadow = 'none';
    }
}

video.addEventListener('loadedmetadata', () => {
    videoDuration = video.duration;
    isVideoReady = true;
    setDocumentHeight();
    currentProgress = 0;
    targetProgress = 0;
    updateVideoFrame();
});

video.addEventListener('canplay', () => {
    if (!isVideoReady) {
        videoDuration = video.duration;
        isVideoReady = true;
        setDocumentHeight();
    }
});

video.addEventListener('seeking', () => {
    isSeeking = true;
});

video.addEventListener('seeked', () => {
    isSeeking = false;
});

function updateVideoFrame() {
    if (!isVideoReady) return;

    const now = performance.now();
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;

    if (docHeight <= 0) {
        applyMotionBlur();
        requestAnimationFrame(updateVideoFrame);
        return;
    }

    // Calculate target progress from actual scroll position
    const scrollProgress = Math.min(scrollTop / docHeight, 1);
    targetProgress = scrollProgress;

    // Detect user scrolling vs inertia
    const scrollDelta = scrollTop - lastScrollY;
    const timeDelta = now - lastScrollTime;

    if (Math.abs(scrollDelta) > 1 && timeDelta < 100) {
        // User is actively scrolling
        isUserScrolling = true;
        velocity = (scrollDelta / docHeight) / (timeDelta / 16.67); // Normalize to per-frame velocity

        // Clear any existing scroll timeout
        clearTimeout(scrollTimeout);
        scrollTimeout = setTimeout(() => {
            isUserScrolling = false;
        }, 100); // Consider scrolling stopped after 100ms
    }

    lastScrollY = scrollTop;
    lastScrollTime = now;

    if (isUserScrolling) {
        // Follow scroll directly with slight smoothing
        currentProgress = targetProgress;
    } else {
        // Apply inertia: continue moving with decaying velocity
        currentProgress += velocity;
        velocity *= INERTIA_FRICTION;

        // Clamp to valid range
        currentProgress = Math.max(0, Math.min(1, currentProgress));

        // If we hit boundaries, stop velocity
        if (currentProgress <= 0 || currentProgress >= 1) {
            velocity = 0;
            currentProgress = Math.max(0, Math.min(1, currentProgress));
        }

        // Stop animating if velocity is negligible
        if (Math.abs(velocity) < INERTIA_MIN_VELOCITY) {
            velocity = 0;
        }
    }

    const targetTime = currentProgress * videoDuration;

    // Update video time (seek smoothly)
    if (!isSeeking && Math.abs(video.currentTime - targetTime) > 0.001) {
        video.currentTime = targetTime;
    }

    // Apply motion blur based on velocity
    applyMotionBlur();

    // Update overlay visibility
    if (currentProgress >= 0.98) {
        overlay.classList.add('visible');
        scrollIndicator.classList.add('hidden');
    } else {
        overlay.classList.remove('visible');
        scrollIndicator.classList.remove('hidden');
    }

    requestAnimationFrame(updateVideoFrame);
}

window.addEventListener('scroll', () => { }, { passive: true });

document.addEventListener('DOMContentLoaded', () => {
    video.load();
    if (video.readyState >= 1) {
        videoDuration = video.duration;
        isVideoReady = true;
        setDocumentHeight();
        lastScrollY = window.scrollY || document.documentElement.scrollTop;
        lastScrollTime = performance.now();
        updateVideoFrame();
    }
});