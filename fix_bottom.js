            // If not premium and day > 1, append a premium overlay
            let lockOverlayHtml = '';
            if (!state.isPremium && dayInfo.day > 1) {
                lockOverlayHtml = `
                    <div class="premium-locked-overlay">
                        <div class="lock-crown">
                            <i class="fas fa-crown"></i>
                        </div>
                        <div style="font-weight: bold; margin-top: 0.5rem;">프리미엄 챌린지</div>
                        <div style="font-size: 0.8rem; margin-top: 0.2rem; opacity: 0.8;">멤버십 가입 후 잠금 해제됩니다.</div>
                    </div>
                `;
            }

            dayCard.innerHTML = `
                <div class="challenge-day-header">
                    <span class="day-badge">Day ${dayInfo.day}</span>
                    <h5 style="margin: 0; font-size: 1rem; color: #fff;">${dayInfo.title}</h5>
                </div>
                <p style="margin: 0.5rem 0 1rem 0; font-size: 0.85rem; color: #a1a6cc;">${dayInfo.desc}</p>
                <button class="complete-btn ${isCompleted ? 'completed' : ''}" style="width: 100%; border: none; padding: 0.75rem; border-radius: 8px; font-weight: bold; cursor: pointer; transition: all 0.2s;">
                    ${isCompleted ? '<i class="fas fa-check-circle"></i> 완료됨' : '챌린지 완료하기'}
                </button>
                ${lockOverlayHtml}
            `;

            DOM.challengeTimeline.appendChild(dayCard);

            // Click event for complete button
            const btn = dayCard.querySelector('.complete-btn');
            btn.addEventListener('click', (e) => {
                if (!state.isPremium && dayInfo.day > 1) {
                    DOM.membershipModal.classList.remove('hidden');
                    return;
                }

                if (!state.challengeProgress[cardKey]) {
                    state.challengeProgress[cardKey] = true;
                    btn.classList.add('completed');
                    btn.innerHTML = '<i class="fas fa-check-circle"></i> 완료됨';
                    saveState();
                    renderChallengeTimeline();
                } else {
                    if (confirm('이 챌린지의 완료 상태를 취소하시겠습니까?')) {
                        state.challengeProgress[cardKey] = false;
                        btn.classList.remove('completed');
                        btn.innerHTML = '챌린지 완료하기';
                        saveState();
                        renderChallengeTimeline();
                    }
                }
            });
        });

        // Update progress bar
        const total = data.days.length;
        const progressPercent = Math.round((completedCount / total) * 100);
        DOM.challengeProgress.style.width = `${progressPercent}%`;
        DOM.challengeText.textContent = `${progressPercent}%`;
    }

    // 13. YOUTUBE / LOCAL VIDEO PLAYER SYSTEM
    const youtubeVideos = [
        {
            id: 'yt-reset-30',
            title: 'Sleep Reset (30분 수면 유도)',
            duration: 30,
            type: 'sleep',
            thumbnail: 'videos/Sleep Reset/Sleep Rest 국문 썸네일/30분 Sleep Reset 국문.png',
            local: {
                ko: {
                    video: 'videos/Sleep Reset/Sleep Rest 국문 영상/Slepp Reset 30 국문.mp4',
                    thumb: 'videos/Sleep Reset/Sleep Rest 국문 썸네일/30분 Sleep Reset 국문.png'
                },
                en: {
                    video: 'videos/Sleep Reset/Sleep Rest 영문 영상/Slepp Reset 30 영문.mp4',
                    thumb: 'videos/Sleep Reset/Sleep Rest 영문 썸네일/30분 Sleep Reset 영문.png'
                }
            }
        },
        {
            id: 'yt-reset-60',
            title: 'Sleep Reset (60분 깊은 수면)',
            duration: 60,
            type: 'sleep',
            thumbnail: 'videos/Sleep Reset/Sleep Rest 국문 썸네일/60분 Sleep Reset 국문.png',
            local: {
                ko: {
                    video: 'videos/Sleep Reset/Sleep Rest 국문 영상/Slepp Reset 60 국문.mp4',
                    thumb: 'videos/Sleep Reset/Sleep Rest 국문 썸네일/60분 Sleep Reset 국문.png'
                },
                en: {
                    video: 'videos/Sleep Reset/Sleep Rest 영문 영상/Slepp Reset 60 영문.mp4',
                    thumb: 'videos/Sleep Reset/Sleep Rest 영문 썸네일/60분 Sleep Reset 영문.png'
                }
            }
        },
        {
            id: 'yt-meditation-30',
            title: 'Meditation (30분 명상 가이드)',
            duration: 30,
            type: 'meditation',
            thumbnail: 'videos/Meditation/Meditation 국문 썸네일/30분 Meditation 국문.png',
            local: {
                ko: {
                    video: 'videos/Meditation/Meditation 국문 영상/Meditation 30 국문.mp4',
                    thumb: 'videos/Meditation/Meditation 국문 썸네일/30분 Meditation 국문.png'
                },
                en: {
                    video: 'videos/Meditation/Meditation 영문 영상/Meditation 30 영문.mp4',
                    thumb: 'videos/Meditation/Meditation 영문 썸네일/30분 Meditation 영문.png'
                }
            }
        },
        {
            id: 'yt-meditation-60',
            title: 'Meditation (60분 명상 가이드)',
            duration: 60,
            type: 'meditation',
            thumbnail: 'videos/Meditation/Meditation 국문 썸네일/60분 Meditation 국문.png',
            local: {
                ko: {
                    video: 'videos/Meditation/Meditation 국문 영상/Meditation 60 국문.mp4',
                    thumb: 'videos/Meditation/Meditation 국문 썸네일/60분 Meditation 국문.png'
                },
                en: {
                    video: 'videos/Meditation/Meditation 영문 영상/Meditation 60 영문.mp4',
                    thumb: 'videos/Meditation/Meditation 영문 썸네일/60분 Meditation 영문.png'
                }
            }
        }
    ];

    let currentYtTypeFilter = 'all';
    let currentYtDurationFilter = 'all';

    function setupYoutubeFilters() {
        if (!DOM.ytFilters) return;
        
        DOM.ytFilters.querySelectorAll('.filter-chip').forEach(btn => {
            btn.addEventListener('click', () => {
                const group = btn.closest('.filter-group');
                if (group.id === 'yt-type-filters') {
                    currentYtTypeFilter = btn.getAttribute('data-filter');
                } else if (group.id === 'yt-duration-filters') {
                    currentYtDurationFilter = btn.getAttribute('data-filter');
                }
                
                group.querySelectorAll('.filter-chip').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                
                renderYoutubeVideos();
            });
        });
    }

    function renderYoutubeVideos() {
        if (!DOM.ytVideosGrid) return;
        DOM.ytVideosGrid.innerHTML = '';

        const filtered = youtubeVideos.filter(video => {
            const matchesType = currentYtTypeFilter === 'all' || video.type === currentYtTypeFilter;
            const matchesDuration = currentYtDurationFilter === 'all' || video.duration === parseInt(currentYtDurationFilter, 10);
            return matchesType && matchesDuration;
        });

        if (filtered.length === 0) {
            DOM.ytVideosGrid.innerHTML = `
                <div class="empty-state-card" style="grid-column: 1/-1; padding: 3rem; text-align: center; color: #8f94b5; background: rgba(255,255,255,0.02); border-radius:12px; border: 1px dashed rgba(255,255,255,0.1);">
                    <i class="fas fa-video-slash" style="font-size: 2rem; margin-bottom: 1rem; color: #434975;"></i>
                    <p>조건에 맞는 영상이 없습니다.</p>
                </div>
            `;
            return;
        }

        filtered.forEach(video => {
            const displayTitle = currentVideoLang === 'ko' 
                ? `${video.duration}분 ${video.type} 세션 (로컬)` 
                : `${video.duration}m ${video.type} Session (Local)`;

            const isLocal = currentVideoSource === 'local';
            const displayThumb = isLocal 
                ? (currentVideoLang === 'ko' ? video.local.ko.thumb : video.local.en.thumb) 
                : video.thumbnail;

            const cardHtml = `
                <div class="yt-video-card" data-id="${video.id}" style="cursor:pointer; background: rgba(255,255,255,0.03); border-radius: 12px; overflow: hidden; transition: transform 0.2s;">
                    <div style="position: relative;">
                        <img src="${displayThumb}" alt="${video.title}" style="width: 100%; height: 160px; object-fit: cover; display: block;" />
                        <div style="position: absolute; bottom: 8px; right: 8px; background: rgba(0,0,0,0.7); padding: 2px 8px; border-radius: 4px; font-size: 0.75rem;">${video.duration}분</div>
                        ${isLocal ? '<div style="position: absolute; top: 8px; left: 8px; background: #6c5ce7; padding: 2px 8px; border-radius: 4px; font-size: 0.75rem; font-weight: bold;">로컬 재생</div>' : ''}
                    </div>
                    <div style="padding: 1rem;">
                        <div style="font-size: 0.8rem; color: #a1a6cc; margin-bottom: 0.5rem; text-transform: uppercase;">${video.type}</div>
                        <h4 style="font-size: 1rem; font-weight: 500; margin: 0 0 0.5rem 0; line-height: 1.4;">${isLocal ? displayTitle : video.title}</h4>
                    </div>
                </div>
            `;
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
        
        if (DOM.videoIframe) {
            DOM.videoIframe.src = '';
            DOM.videoIframe.classList.add('hidden');
        }
        
        const fallbackEl = document.getElementById('video-fallback');
        const guideEl = document.getElementById('server-guide-box');
        if (fallbackEl) fallbackEl.classList.add('hidden');
        if (guideEl) guideEl.classList.add('hidden');

        const displayTitle = currentVideoSource === 'local'
            ? (currentVideoLang === 'ko' 
                ? `${video.duration}분 ${video.type} 세션 (로컬)` 
                : `${video.duration}m ${video.type} Session (Local)`)
            : video.title;

        if (DOM.videoModalCategory) DOM.videoModalCategory.textContent = `Sleep ${video.type} | ${video.duration}분 명상`;
        if (DOM.videoModalTitle) DOM.videoModalTitle.textContent = displayTitle;

        if (currentVideoSource === 'local') {
            if (DOM.videoLocal) {
                const localVideoPath = currentVideoLang === 'ko' ? video.local.ko.video : video.local.en.video;
                DOM.videoLocal.src = localVideoPath;
                DOM.videoLocal.style.display = 'block';
                DOM.videoLocal.load();
                DOM.videoLocal.play().catch(err => {
                    console.error("Local video play failed:", err);
                });
            }
        } else {
            const isLocalFile = window.location.protocol === 'file:';
            if (isLocalFile) {
                if (fallbackEl) {
                    fallbackEl.classList.remove('hidden');
                    const link = document.getElementById('video-fallback-link');
                    if (link) link.href = `https://www.youtube.com/watch?v=${video.id}`;
                }
            } else {
                if (DOM.videoIframe) {
                    DOM.videoIframe.src = `https://www.youtube.com/embed/${video.id}?autoplay=1&rel=0`;
                    DOM.videoIframe.classList.remove('hidden');
                }
            }
        }

        if (DOM.videoModalClose) {
            DOM.videoModalClose.addEventListener('click', stopYoutubeVideo);
        }

        if (DOM.videoLocal) {
            DOM.videoLocal.addEventListener('click', (e) => {
                e.stopPropagation();
                if (DOM.videoLocal.paused) {
                    DOM.videoLocal.play().catch(err => console.error("Play failed on click:", err));
                } else {
                    DOM.videoLocal.pause();
                }
            });
        }

        if (DOM.videoPlayerModal) {
            DOM.videoPlayerModal.addEventListener('click', (e) => {
                if (e.target === DOM.videoPlayerModal) {
                    stopYoutubeVideo();
                }
            });
        }

        const serverBtn = document.getElementById('video-fallback-server-btn');
        if (serverBtn && guideEl) {
            serverBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                guideEl.classList.toggle('hidden');
            });
        }
    }

    // 14. INITIAL EXECUTION ON LOAD
    updateStatsUI();
    setupMembershipUI();
    renderMoodHistory();
    renderDiagnosisQuestions();
    setupYoutubeFilters();
    renderYoutubeVideos();
    if (state.diagnosedType) {
        displayDiagnosisResult();
    } else {
        renderChallengeTimeline();
    }
});
