            if (isLocalFile) {
                if (fallbackEl) {
                    fallbackEl.classList.remove('hidden');
                    const link = document.getElementById('video-fallback-link');
                    if (link) link.href = https://www.youtube.com/watch?v= + video.id;
                }
            } else {
                if (DOM.videoIframe) {
                    DOM.videoIframe.src = https://www.youtube.com/embed/ + video.id + ?autoplay=1&rel=0;
                    DOM.videoIframe.classList.remove('hidden');
                }
            }
