                    <i class=""fas fa-video-slash"" style=""font-size: 2rem; margin-bottom: 1rem; color: #434975;""></i>
                    <p>조건에 맞는 영상이 없습니다.</p>
                </div>
            ;
            return;
        }

        filtered.forEach(video => {
            const displayTitle = currentVideoLang === 'ko' 
                ? ${video.duration}분  세션 (로컬) 
                : ${video.duration}m  Session (Local);

            const isLocal = currentVideoSource === 'local';

            const cardHtml = 
                <div class=""yt-video-card"" data-id="""" style=""cursor:pointer; background: rgba(255,255,255,0.03); border-radius: 12px; overflow: hidden; transition: transform 0.2s;"">
                    <div style=""position: relative;"">
                        <img src="""" alt="""" style=""width: 100%; height: 160px; object-fit: cover; display: block;"" />
                        <div style=""position: absolute; bottom: 8px; right: 8px; background: rgba(0,0,0,0.7); padding: 2px 8px; border-radius: 4px; font-size: 0.75rem;"">분</div>
                        
                    </div>
                    <div style=""padding: 1rem;"">
                        <div style=""font-size: 0.8rem; color: #a1a6cc; margin-bottom: 0.5rem; text-transform: uppercase;""></div>
                        <h4 style=""font-size: 1rem; font-weight: 500; margin: 0 0 0.5rem 0; line-height: 1.4;""></h4>
                    </div>
                </div>
            ;
            DOM.ytVideosGrid.insertAdjacentHTML('beforeend', cardHtml);
        });

        document.querySelectorAll('.yt-video-card').forEach(card => {
            card.addEventListener('click', () => {
                const id = card.getAttribute('data-id');
                const v = youtubeVideos.find(x => x.id === id);
                if (v) playYoutubeVideo(v);
            });
        });
    }

    function stopYoutubeVideo() {
        if (DOM.videoIframe) {
            DOM.videoIframe.src = '';
            DOM.videoIframe.classList.add('hidden');
        }
        if (DOM.videoLocal) {
            DOM.videoLocal.pause();
            DOM.videoLocal.currentTime = 0;
            DOM.videoLocal.style.display = 'none';
        }
        if (DOM.videoPlayerModal) {
            DOM.videoPlayerModal.classList.add('hidden');
        }
    }

    function playYoutubeVideo(video) {
        if (!DOM.videoPlayerModal) return;
        
        DOM.videoPlayerModal.classList.remove('hidden');
