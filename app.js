/* ==========================================================================
   K-WaveCare (耳?댁썾?대툕耳?? - Core Application Logic
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    // 1. STATE & STORAGE MANAGEMENT
    const state = {
        isPremium: localStorage.getItem('k_wave_care_is_premium') === 'true',
        userStats: JSON.parse(localStorage.getItem('k_wave_care_stats')) || {
            streak: 0,
            minutes: 0,
            sessions: 0,
            lastActiveDate: null
        },
        currentView: 'home',
        activeAudio: null, // 'bell', 'rain', 'waves', or null
        mixerActive: false,
        audioPlaying: false,
        activeGuide: null, // { title, duration, elapsed, timerInterval }
        breatheActive: false,
        breatheInterval: null,
        breatheTimeLeft: 0,
        breatheCycleStep: 'ready', // 'inhale', 'hold', 'exhale', 'rest'
        paymentPlan: { name: '연간 프리미엄', price: 59000, code: 'annual' },
        paymentMethod: 'toss',
        // ?섎㈃?먭?吏꾨떒 諛?梨뚮┛吏 ?곹깭 異붽?
        diagnosedType: localStorage.getItem('k_wave_care_diagnosed_type') || null, // 'Calm', 'Deep', 'Reset'
        challengeProgress: JSON.parse(localStorage.getItem('k_wave_care_challenge_progress')) || {}
    };

    // Initialize LocalStorage if empty
    if (!localStorage.getItem('k_wave_care_stats')) {
        saveStats();
    }
    
    // Web Audio Synthesizer Class (offline-reliable soundscape generation)
    class WaveSynthesizer {
        constructor() {
            this.ctx = null;
            this.nodes = {};
            this.activeSounds = {
                wave: false,
                rain: false,
                bowl: false,
                fire: false
            };
        }

        initContext() {
            if (!this.ctx) {
                this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            }
            if (this.ctx.state === 'suspended') {
                this.ctx.resume();
            }
        }

        // Noise buffer helper (Pink noise for natural sea/rain feel)
        createNoiseBuffer() {
            const bufferSize = 4 * this.ctx.sampleRate;
            const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
            const data = buffer.getChannelData(0);
            
            // Generate Pink Noise
            let b0, b1, b2, b3, b4, b5, b6;
            b0 = b1 = b2 = b3 = b4 = b5 = b6 = 0.0;
            for (let i = 0; i < bufferSize; i++) {
                const white = Math.random() * 2 - 1;
                b0 = 0.99886 * b0 + white * 0.0555179;
                b1 = 0.99332 * b1 + white * 0.0750759;
                b2 = 0.96900 * b2 + white * 0.1538520;
                b3 = 0.86650 * b3 + white * 0.3104856;
                b4 = 0.55000 * b4 + white * 0.5329522;
                b5 = -0.7616 * b5 - white * 0.0168980;
                data[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
                data[i] *= 0.11; // estimate volume compensation
                b6 = white * 0.115926;
            }
            return buffer;
        }

        startWaveSound(volume) {
            this.initContext();
            if (this.activeSounds.wave) return;
            
            // Sea Wave synth: Pink noise modulated by low LFO (0.08 Hz)
            const noise = this.ctx.createBufferSource();
            noise.buffer = this.createNoiseBuffer();
            noise.loop = true;

            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(400, this.ctx.currentTime);

            const gain = this.ctx.createGain();
            gain.gain.setValueAtTime(0.01, this.ctx.currentTime);

            // Modulator (the ocean tide wave)
            const osc = this.ctx.createOscillator();
            osc.frequency.setValueAtTime(0.08, this.ctx.currentTime); // ~12 seconds cycle
            
            const oscGain = this.ctx.createGain();
            oscGain.gain.setValueAtTime(0.05, this.ctx.currentTime); // modulate volume

            osc.connect(oscGain);
            oscGain.connect(gain.gain); // hook LFO to volume gain

            noise.connect(filter);
            filter.connect(gain);
            gain.connect(this.ctx.destination);

            osc.start();
            noise.start();

            // Store references
            this.nodes.waveOsc = osc;
            this.nodes.waveSource = noise;
            this.nodes.waveGain = gain;
            
            this.setVolume('wave', volume);
            this.activeSounds.wave = true;
        }

        stopWaveSound() {
            if (this.nodes.waveSource) {
                try {
                    this.nodes.waveSource.stop();
                    this.nodes.waveOsc.stop();
                } catch(e){}
                this.activeSounds.wave = false;
            }
        }

        startRainSound(volume) {
            this.initContext();
            if (this.activeSounds.rain) return;

            const noise = this.ctx.createBufferSource();
            noise.buffer = this.createNoiseBuffer();
            noise.loop = true;

            // Bandpass filter for rain droplets sound
            const filter = this.ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(1000, this.ctx.currentTime);
            filter.Q.setValueAtTime(1, this.ctx.currentTime);

            const gain = this.ctx.createGain();
            gain.gain.setValueAtTime(volume / 100 * 0.25, this.ctx.currentTime);

            noise.connect(filter);
            filter.connect(gain);
            gain.connect(this.ctx.destination);

            noise.start();

            this.nodes.rainSource = noise;
            this.nodes.rainGain = gain;
            this.activeSounds.rain = true;
        }

        stopRainSound() {
            if (this.nodes.rainSource) {
                try { this.nodes.rainSource.stop(); } catch(e){}
                this.activeSounds.rain = false;
            }
        }

        startBowlSound(volume) {
            this.initContext();
            if (this.activeSounds.bowl) return;

            const gain = this.ctx.createGain();
            gain.gain.setValueAtTime(volume / 100 * 0.25, this.ctx.currentTime);
            gain.connect(this.ctx.destination);

            // Singing bowl consists of a fundamental frequency (150Hz) + harmonics with slow LFO pitch drift
            const frequencies = [150, 225, 301, 452];
            const oscillators = [];

            frequencies.forEach((f, idx) => {
                const osc = this.ctx.createOscillator();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(f, this.ctx.currentTime);

                // Slight pitch modulation
                const lfo = this.ctx.createOscillator();
                lfo.frequency.setValueAtTime(0.2 + idx * 0.1, this.ctx.currentTime);
                const lfoGain = this.ctx.createGain();
                lfoGain.gain.setValueAtTime(1.5, this.ctx.currentTime);

                lfo.connect(lfoGain);
                lfoGain.connect(osc.frequency);

                const oscVol = this.ctx.createGain();
                oscVol.gain.setValueAtTime(idx === 0 ? 0.3 : 0.05, this.ctx.currentTime);

                osc.connect(oscVol);
                oscVol.connect(gain);

                lfo.start();
                osc.start();
                oscillators.push({ osc, lfo });
            });

            this.nodes.bowlGain = gain;
            this.nodes.bowlOscs = oscillators;
            this.activeSounds.bowl = true;
        }

        stopBowlSound() {
            if (this.nodes.bowlOscs) {
                this.nodes.bowlOscs.forEach(o => {
                    try {
                        o.osc.stop();
                        o.lfo.stop();
                    } catch(e){}
                });
                this.activeSounds.bowl = false;
            }
        }

        startFireSound(volume) {
            this.initContext();
            if (this.activeSounds.fire) return;

            // Generate crackling fire sound via randomized impulse triggers (pop sounds)
            const scriptNode = this.ctx.createScriptProcessor(4096, 0, 1);
            scriptNode.onaudioprocess = (audioProcessingEvent) => {
                const outputBuffer = audioProcessingEvent.outputBuffer;
                const channelData = outputBuffer.getChannelData(0);
                for (let sample = 0; sample < outputBuffer.length; sample++) {
                    channelData[sample] = 0;
                    // Sparkle crackle random chance
                    if (Math.random() < 0.0007) {
                        channelData[sample] = (Math.random() * 2 - 1) * 0.5; // sharp spike
                    }
                    // Soft flame rumble
                    channelData[sample] += (Math.random() * 2 - 1) * 0.015;
                }
            };

            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(3000, this.ctx.currentTime);

            const gain = this.ctx.createGain();
            gain.gain.setValueAtTime(volume / 100 * 1.5, this.ctx.currentTime);

            scriptNode.connect(filter);
            filter.connect(gain);
            gain.connect(this.ctx.destination);

            this.nodes.fireScript = scriptNode;
            this.nodes.fireGain = gain;
            this.activeSounds.fire = true;
        }

        stopFireSound() {
            if (this.nodes.fireScript) {
                this.nodes.fireScript.disconnect();
                this.activeSounds.fire = false;
            }
        }

        // Trigger a chime/bell sound for breathing cue or session start
        playChime() {
            this.initContext();
            const now = this.ctx.currentTime;
            
            const osc1 = this.ctx.createOscillator();
            const osc2 = this.ctx.createOscillator();
            const gain = this.ctx.createGain();

            osc1.type = 'sine';
            osc1.frequency.setValueAtTime(440, now); // A4
            
            osc2.type = 'sine';
            osc2.frequency.setValueAtTime(880, now); // harmonic

            gain.gain.setValueAtTime(0.15, now);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 3); // 3 seconds decay

            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(this.ctx.destination);

            osc1.start(now);
            osc2.start(now);
            
            osc1.stop(now + 3);
            osc2.stop(now + 3);
        }

        setVolume(soundType, val) {
            const fraction = val / 100;
            if (soundType === 'wave' && this.nodes.waveGain) {
                this.nodes.waveGain.gain.setValueAtTime(fraction * 0.25, this.ctx.currentTime);
            } else if (soundType === 'rain' && this.nodes.rainGain) {
                this.nodes.rainGain.gain.setValueAtTime(fraction * 0.25, this.ctx.currentTime);
            } else if (soundType === 'bowl' && this.nodes.bowlGain) {
                this.nodes.bowlGain.gain.setValueAtTime(fraction * 0.25, this.ctx.currentTime);
            } else if (soundType === 'fire' && this.nodes.fireGain) {
                this.nodes.fireGain.gain.setValueAtTime(fraction * 1.5, this.ctx.currentTime);
            }
        }

        stopAll() {
            this.stopWaveSound();
            this.stopRainSound();
            this.stopBowlSound();
            this.stopFireSound();
        }
    }

    const synth = new WaveSynthesizer();

    // 2. DOM ELEMENT SELECTORS
    const DOM = {
        // Navigation items
        navLinks: document.querySelectorAll('.nav-item'),
        sections: document.querySelectorAll('.view-section'),
        logoLink: document.getElementById('logo-link'),
        headerCtaBtn: document.getElementById('header-cta-btn'),
        premiumBadge: document.getElementById('premium-status-badge'),
        signupNavBtn: document.getElementById('signup-nav-btn'),
        signupModal: document.getElementById('signup-modal'),
        closeSignupModalBtn: document.getElementById('close-signup-modal'),
        signupForm: document.getElementById('signup-form'),
        
        mypageModal: document.getElementById('mypage-modal'),
        closeMypageModalBtn: document.getElementById('close-mypage-modal'),
        mypageName: document.getElementById('mypage-name'),
        mypageAge: document.getElementById('mypage-age'),
        mypageEmail: document.getElementById('mypage-email'),
        mypagePhone: document.getElementById('mypage-phone'),
        mypageLogoutBtn: document.getElementById('mypage-logout-btn'),
        mypageDeleteBtn: document.getElementById('mypage-delete-btn'),
        
        // Navigation triggers on landing
        heroStartBtn: document.getElementById('hero-start-btn'),
        heroPricingBtn: document.getElementById('hero-pricing-btn'),
        sidebarUpgradeBtn: document.getElementById('sidebar-upgrade-btn'),

        // Stats elements
        streakNum: document.getElementById('stat-streak'),
        minutesNum: document.getElementById('stat-minutes'),
        sessionsNum: document.getElementById('stat-sessions'),

        // Dashboard selectors
        tabBtns: document.querySelectorAll('.tab-btn'),
        tabPanes: document.querySelectorAll('.tab-pane'),
        playAudioBtns: document.querySelectorAll('.play-audio-btn'),

        // Sound Mixer Sliders
        sliders: {
            wave: document.getElementById('slider-wave'),
            rain: document.getElementById('slider-rain'),
            bowl: document.getElementById('slider-bowl'),
            fire: document.getElementById('slider-fire')
        },
        mixerResetBtn: document.getElementById('mixer-reset-btn'),
        mixerSaveBtn: document.getElementById('mixer-save-btn'),

        // Mood logger elements
        moodBtns: document.querySelectorAll('.mood-btn'),
        moodMsg: document.getElementById('mood-logged-msg'),
        moodHistoryList: document.getElementById('mood-history-list'),

        // Breathe bubble elements
        miniBubble: document.getElementById('mini-bubble-element'),
        miniBubbleText: document.getElementById('mini-bubble-text'),
        miniBreatheBtn: document.getElementById('mini-breathe-action-btn'),
        
        mainBubble: document.getElementById('breathe-bubble'),
        breatheStatusText: document.getElementById('breathe-status-text'),
        breatheTimerText: document.getElementById('breathe-timer-text'),
        breatheStartBtn: document.getElementById('breathe-start-btn'),
        breatheStopBtn: document.getElementById('breathe-stop-btn'),
        breatheTipText: document.getElementById('breathe-tip-text'),
        presetBtns: document.querySelectorAll('.preset-btn'),

        // Floating global audio player
        globalPlayer: document.getElementById('global-player'),
        playerTitle: document.getElementById('player-title'),
        playerType: document.getElementById('player-type'),
        playerBtnPlay: document.getElementById('player-btn-play'),
        playerBtnPrev: document.getElementById('player-btn-prev'),
        playerBtnNext: document.getElementById('player-btn-next'),
        playerBtnClose: document.getElementById('player-btn-close'),
        playerTimeCurrent: document.getElementById('player-time-current'),
        playerTimeTotal: document.getElementById('player-time-total'),
        playerProgressBarFill: document.getElementById('player-progress-fill'),
        playerProgressBarBg: document.getElementById('player-progress-bg'),
        playerVolume: document.getElementById('player-volume'),
        playerIcon: document.getElementById('player-indicator-icon'),

        // Payment / Premium Subscription Modal elements
        paymentModal: document.getElementById('payment-modal'),
        paymentModalClose: document.getElementById('payment-modal-close'),
        paymentCancelBtn: document.getElementById('payment-cancel-btn'),
        paymentSubmitBtn: document.getElementById('payment-submit-btn'),
        payMethodBtns: document.querySelectorAll('.pay-method-btn'),
        simplePayForm: document.getElementById('simple-pay-form'),
        cardPayForm: document.getElementById('card-pay-form'),
        modalPlanName: document.getElementById('modal-plan-name'),
        modalPlanPrice: document.getElementById('modal-plan-price'),
        simModalPrice: document.getElementById('sim-modal-price'),
        pricingNavBtn: document.getElementById('pricing-nav-btn'),

        // ?섎㈃吏꾨떒 諛?7??梨뚮┛吏 愿????됲꽣 異붽?
        diagnosePromoWidget: document.getElementById('diagnose-promo-widget'),
        diagnosePromoBtn: document.getElementById('diagnose-promo-btn'),
        diagForm: document.getElementById('diag-form'),
        diagSection: document.getElementById('diag-form'),
        diagResultSection: document.getElementById('diagnosis-result-card'),
        diagnoseResultCard: document.getElementById('diagnosis-result-card'),
        diagnoseResultTitle: document.getElementById('diagnosis-result-title'),
        diagnoseCheckCount: document.getElementById('diagnosis-check-count'),
        diagnoseResultDesc: document.getElementById('diagnosis-result-desc'),
        activateChallengeBtn: document.getElementById('activate-challenge-btn'),
        diagnoseResetBtn: document.getElementById('diagnose-reset-btn'),
        
        challengeTypeBadge: document.getElementById('challenge-type-badge'),
        challengeMainTitle: document.getElementById('challenge-main-title'),
        challengeMainDesc: document.getElementById('challenge-main-desc'),
        challengeDaysContainer: document.getElementById('challenge-days-container'),
        challengeProgressBar: document.getElementById('challenge-progress-bar'),
        challengeProgressText: document.getElementById('challenge-progress-text'),

        modalPlanCards: document.querySelectorAll('.modal-plan-card'),
        youtubeModal: document.getElementById('youtube-modal'),
        youtubeModalClose: document.getElementById('youtube-modal-close'),
        youtubeToolkitBtn: document.getElementById('youtube-toolkit-btn'),
        copyToolkitBtns: document.querySelectorAll('.copy-toolkit-btn'),

        // ?좏뒠釉?濡쒖뺄 ?섎㈃ ?곸긽愿 ??됲꽣
        ytFilterType: document.getElementById('yt-filter-type'),
        ytFilterDuration: document.getElementById('yt-filter-duration'),
        ytVideosGrid: document.getElementById('youtube-videos-grid'),
        videoPlayerModal: document.getElementById('video-player-modal'),
        videoModalClose: document.getElementById('video-modal-close'),
        videoIframe: document.getElementById('video-iframe'),
        videoLocal: document.getElementById('video-local'),
        videoSourceToggle: document.getElementById('video-source-toggle'),
        videoLangToggle: document.getElementById('video-lang-toggle'),
        videoModalCategory: document.getElementById('video-modal-category'),
        videoModalTitle: document.getElementById('video-modal-title'),

        // Toast notifications
        toast: document.getElementById('toast-message')
    };

    // 3. EVENT LISTENERS SETUP
    
    // View Switcher (Section navigation)
    function switchView(targetSectionId) {
        // Toggle Active Sections
        DOM.sections.forEach(sec => {
            if (sec.id === `sec-${targetSectionId}`) {
                sec.classList.add('active');
            } else {
                sec.classList.remove('active');
            }
        });

        // Toggle Active Navigation Links
        DOM.navLinks.forEach(link => {
            if (link.getAttribute('data-section') === targetSectionId) {
                link.classList.add('active');
            } else {
                link.classList.remove('active');
            }
        });

        state.currentView = targetSectionId;
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    DOM.navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const section = link.getAttribute('data-section');
            switchView(section);
        });
    });

    DOM.logoLink.addEventListener('click', (e) => {
        e.preventDefault();
        switchView('home');
    });

    DOM.headerCtaBtn.addEventListener('click', () => switchView('dashboard'));
    DOM.heroStartBtn.addEventListener('click', () => switchView('dashboard'));
    DOM.heroPricingBtn.addEventListener('click', () => switchView('pricing'));

    if (DOM.diagnosePromoBtn) {
        DOM.diagnosePromoBtn.addEventListener('click', () => {
            switchView('diagnose');
            document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
            const diagNavBtn = document.querySelector('.nav-item[data-section="diagnose"]');
            if (diagNavBtn) diagNavBtn.classList.add('active');
        });
    }

    // 4. STATS LOGIC (LocalStorage-backed metrics)
    function updateStatsUI() {
        DOM.streakNum.textContent = state.userStats.streak;
        DOM.minutesNum.textContent = state.userStats.minutes;
        DOM.sessionsNum.textContent = state.userStats.sessions;
    }

    function saveStats() {
        localStorage.setItem('k_wave_care_stats', JSON.stringify(state.userStats));
    }

    function saveState() {
        if (state.diagnosedType) {
            localStorage.setItem('k_wave_care_diagnosed_type', state.diagnosedType);
        } else {
            localStorage.removeItem('k_wave_care_diagnosed_type');
        }
        localStorage.setItem('k_wave_care_challenge_progress', JSON.stringify(state.challengeProgress));
    }

    function recordActivity(minutes) {
        const today = new Date().toDateString();
        
        if (state.userStats.lastActiveDate !== today) {
            // Check if last activity was yesterday to increment streak
            if (state.userStats.lastActiveDate) {
                const lastDate = new Date(state.userStats.lastActiveDate);
                const diffTime = Math.abs(new Date() - lastDate);
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                
                if (diffDays === 1) {
                    state.userStats.streak += 1;
                } else if (diffDays > 1) {
                    state.userStats.streak = 1; // Streak reset but active today
                }
            } else {
                state.userStats.streak = 1; // First day streak
            }
            state.userStats.lastActiveDate = today;
        }

        state.userStats.minutes += minutes;
        state.userStats.sessions += 1;
        saveStats();
        updateStatsUI();
        showToast(`?럦 ?섍퀬?섏뀲?듬땲?? ${minutes}遺??몄뀡 ?꾨즺. ?꾩쟻 ${state.userStats.minutes}遺?湲곕줉 ?ъ꽦.`);
    }

    // 5. PREMIUM AND MEMBERSHIP CHECKS
    function setupMembershipUI() {
        if (state.isPremium) {
            DOM.premiumBadge.classList.add('activated');
            DOM.premiumBadge.innerHTML = `<span class="icon">👑</span> <span class="badge-text">VIP 프리미엄 멤버</span>`;
            
            // Remove locks on CSS classes
            document.querySelectorAll('.premium-locked').forEach(el => {
                el.classList.remove('premium-locked');
            });
            
            // Enable locked mixers
            DOM.sliders.fire.disabled = false;
            const sliderLabel = DOM.sliders.fire.parentElement.querySelector('.slider-val');
            if (sliderLabel) sliderLabel.textContent = 'OFF';

            // Hide sidebar premium promo ad
            const ad = document.getElementById('premium-sidebar-ad');
            if (ad) ad.style.display = 'none';
        } else {
            DOM.premiumBadge.classList.remove('activated');
            DOM.premiumBadge.innerHTML = `<span class="icon">👑</span> <span class="badge-text">Free 체험 중</span>`;
            
            // Restore locks if not premium
            const ad = document.getElementById('premium-sidebar-ad');
            if (ad) ad.style.display = 'block';
        }
        renderChallengeTimeline();
        if (typeof renderYoutubeVideos === 'function') {
            renderYoutubeVideos();
        }
    }

    // 6. CONTENT CATEGORY TABS SWITCHER
    DOM.tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetTab = btn.getAttribute('data-tab');
            
            DOM.tabBtns.forEach(b => b.classList.remove('active'));
            DOM.tabPanes.forEach(pane => pane.classList.remove('active'));
            
            btn.classList.add('active');
            document.getElementById(`tab-${targetTab}`).classList.add('active');
        });
    });

    // 7. MULTI-SOUND MIXER CONTROLLERS
    function updateMixerValues(slider) {
        const sound = slider.getAttribute('data-sound');
        const val = parseInt(slider.value, 10);
        const label = slider.parentElement.querySelector('.slider-val');

        if (label) {
            label.textContent = val === 0 ? 'OFF' : `${val}%`;
        }

        if (val > 0) {
            state.mixerActive = true;
            if (sound === 'wave') synth.startWaveSound(val);
            else if (sound === 'rain') synth.startRainSound(val);
            else if (sound === 'bowl') synth.startBowlSound(val);
            else if (sound === 'fire') synth.startFireSound(val);
            
            synth.setVolume(sound, val);
        } else {
            // Stop sound if zero
            if (sound === 'wave') synth.stopWaveSound();
            else if (sound === 'rain') synth.stopRainSound();
            else if (sound === 'bowl') synth.stopBowlSound();
            else if (sound === 'fire') synth.stopFireSound();
        }
    }

    // Mixers slider inputs event listeners
    Object.values(DOM.sliders).forEach(slider => {
        slider.addEventListener('input', () => {
            // If premium check
            const parentRow = slider.closest('.mixer-row');
            if (parentRow.classList.contains('premium-locked') && !state.isPremium) {
                slider.value = 0;
                openPaymentDialog('연간 프리미엄', 59000);
                return;
            }
            updateMixerValues(slider);
        });
    });

    DOM.mixerResetBtn.addEventListener('click', () => {
        Object.values(DOM.sliders).forEach(slider => {
            slider.value = 0;
            const label = slider.parentElement.querySelector('.slider-val');
            if (label) {
                label.textContent = slider.disabled ? '🔒 LOCKED' : 'OFF';
            }
        });
        synth.stopAll();
        state.mixerActive = false;
        showToast('🛑 모든 자연 소리가 종료되었습니다.');
    });

    DOM.mixerSaveBtn.addEventListener('click', () => {
        synth.initContext();
        synth.playChime();
        showToast('?쭣?띯셽截??ㅻ뵒??誘뱀꽌 援ъ꽦???꾩옱 釉뚮씪?곗? ?몄뀡?????諛??쒖꽦?붾릺?덉뒿?덈떎.');
    });

    // 8. AUDIO PLAYER LOGIC & PROGRESS
    DOM.playAudioBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const card = btn.closest('.content-card, .daily-hero-card');
            
            // Check premium locks
            if (card && card.classList.contains('premium-locked') && !state.isPremium) {
                e.preventDefault();
                openPaymentDialog('연간 프리미엄', 59000);
                return;
            }

            const title = btn.getAttribute('data-title');
            const type = btn.getAttribute('data-type') || '紐낆긽';
            const src = btn.getAttribute('data-src');

            startGlobalTrack(title, type, src);
        });
    });

    function startGlobalTrack(title, type, synthSource) {
        // Init Audio Context on first interaction
        synth.initContext();
        synth.playChime();

        // Clear existing interval
        if (state.activeGuide && state.activeGuide.timerInterval) {
            clearInterval(state.activeGuide.timerInterval);
        }

        // Show player bar
        DOM.globalPlayer.classList.remove('hidden');

        let durationSeconds = 600; // 10 minutes default
        if (title.includes('첫걸음')) durationSeconds = 420; // 7 mins
        else if (title.includes('시선')) durationSeconds = 720; // 12 mins
        else if (title.includes('빈자리')) durationSeconds = 1500; // 25 mins
        else if (title.includes('??섏닔')) durationSeconds = 2400; // 40 mins
        else if (title.includes('통나무집')) durationSeconds = 2100; // 35 mins
        else if (title.includes('릴렉싱')) durationSeconds = 480; // 8 mins
        else if (title.includes('이완 요가')) durationSeconds = 900; // 15 mins

        // Set state
        state.activeGuide = {
            title: title,
            type: type,
            duration: durationSeconds,
            elapsed: 0,
            synthSource: synthSource
        };

        DOM.playerTitle.textContent = title;
        DOM.playerType.textContent = `${type === 'meditation' ? '명상 가이드' : type === 'sleep' ? '수면 스토리' : '데일리 케어'} | ${Math.round(durationSeconds/60)}분`;
        
        // Emoji adjustments
        let emoji = '🧘';
        if (type === 'sleep') emoji = '🌙';
        else if (type === 'move') emoji = '🧘';
        DOM.playerIcon.textContent = emoji;

        DOM.playerTimeTotal.textContent = formatTime(durationSeconds);
        DOM.playerTimeCurrent.textContent = '00:00';
        DOM.playerProgressBarFill.style.width = '0%';

        state.audioPlaying = true;
        updatePlayerToggleBtn();

        // Start synthesizers in the background according to source
        synth.stopAll();
        if (synthSource === 'synthesized-rain') {
            synth.startRainSound(40);
        } else if (synthSource === 'synthesized-waves') {
            synth.startWaveSound(50);
        } else {
            // General bell source has an initial chime and then plays low singing bowl ambient humming
            synth.startBowlSound(30);
        }

        // Start progress intervals
        state.activeGuide.timerInterval = setInterval(() => {
            if (!state.audioPlaying) return;
            
            state.activeGuide.elapsed += 1;
            DOM.playerTimeCurrent.textContent = formatTime(state.activeGuide.elapsed);
            
            const percent = (state.activeGuide.elapsed / state.activeGuide.duration) * 100;
            DOM.playerProgressBarFill.style.width = `${percent}%`;

            if (state.activeGuide.elapsed >= state.activeGuide.duration) {
                // Session completed!
                clearInterval(state.activeGuide.timerInterval);
                synth.stopAll();
                state.audioPlaying = false;
                updatePlayerToggleBtn();
                recordActivity(Math.round(state.activeGuide.duration / 60));
                DOM.globalPlayer.classList.add('hidden');
            }
        }, 1000);
        
        showToast(`"${title}" 재생을 시작합니다.`);
    }

    function formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    function updatePlayerToggleBtn() {
        const playSvg = DOM.playerBtnPlay.querySelector('.play-svg');
        const pauseSvg = DOM.playerBtnPlay.querySelector('.pause-svg');

        if (state.audioPlaying) {
            playSvg.classList.add('hidden');
            pauseSvg.classList.remove('hidden');
        } else {
            playSvg.classList.remove('hidden');
            pauseSvg.classList.add('hidden');
        }
    }

    DOM.playerBtnPlay.addEventListener('click', () => {
        state.audioPlaying = !state.audioPlaying;
        updatePlayerToggleBtn();
        
        // Control Synth engine dynamically
        if (state.audioPlaying) {
            if (state.activeGuide) {
                const src = state.activeGuide.synthSource;
                if (src === 'synthesized-rain') synth.startRainSound(40);
                else if (src === 'synthesized-waves') synth.startWaveSound(50);
                else synth.startBowlSound(30);
            }
        } else {
            synth.stopAll();
        }
    });

    DOM.playerBtnClose.addEventListener('click', () => {
        if (state.activeGuide && state.activeGuide.timerInterval) {
            clearInterval(state.activeGuide.timerInterval);
        }
        synth.stopAll();
        state.audioPlaying = false;
        state.activeGuide = null;
        DOM.globalPlayer.classList.add('hidden');
    });

    // Handle progress bar clicks to scrub audio time
    DOM.playerProgressBarBg.addEventListener('click', (e) => {
        if (!state.activeGuide) return;
        const rect = DOM.playerProgressBarBg.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const width = rect.width;
        const clickPercentage = clickX / width;
        
        const newElapsed = Math.floor(state.activeGuide.duration * clickPercentage);
        state.activeGuide.elapsed = newElapsed;
        
        DOM.playerTimeCurrent.textContent = formatTime(newElapsed);
        DOM.playerProgressBarFill.style.width = `${clickPercentage * 100}%`;
    });

    // Volume adjustment
    DOM.playerVolume.addEventListener('input', () => {
        const vol = parseInt(DOM.playerVolume.value, 10);
        if (state.activeGuide) {
            const src = state.activeGuide.synthSource;
            let type = 'bowl';
            if (src === 'synthesized-rain') type = 'rain';
            else if (src === 'synthesized-waves') type = 'wave';
            synth.setVolume(type, vol);
        }
    });

    // Previous / Next simulation controls
    DOM.playerBtnNext.addEventListener('click', () => {
        showToast('⏭ 다음 추천 세션으로 넘어갑니다.');
        startGlobalTrack('오늘의 파도: 내면의 뿌리내리기', 'meditation', 'synthesized-bell');
    });

    DOM.playerBtnPrev.addEventListener('click', () => {
        showToast('⏮ 이전 세션으로 돌아갑니다.');
    });


    // 9. DAILY MOOD JOURNAL LOGGING
    DOM.moodBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const mood = btn.getAttribute('data-mood');
            const emoji = btn.querySelector('.mood-emoji').textContent;
            const name = btn.querySelector('.mood-name').textContent;

            // Update UI selection state
            DOM.moodBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            // Log mood to LocalStorage
            logMood(mood, emoji, name);
        });
    });

    function logMood(mood, emoji, name) {
        const moodsLog = JSON.parse(localStorage.getItem('k_wave_care_mood_logs')) || [];
        const timestamp = new Date();
        const formattedDate = `${timestamp.getMonth() + 1}/${timestamp.getDate()} ${timestamp.getHours().toString().padStart(2, '0')}:${timestamp.getMinutes().toString().padStart(2, '0')}`;
        
        moodsLog.unshift({ mood, emoji, name, date: formattedDate });
        
        // Cap history to 5 items
        if (moodsLog.length > 5) {
            moodsLog.pop();
        }

        localStorage.setItem('k_wave_care_mood_logs', JSON.stringify(moodsLog));
        
        // Show alert message in sidebar
        DOM.moodMsg.classList.add('show');
        setTimeout(() => {
            DOM.moodMsg.classList.remove('show');
        }, 3000);

        renderMoodHistory();
        showToast(`오늘의 기분("${name}")이 무사히 기록되었습니다.`);
    }

    function renderMoodHistory() {
        const moodsLog = JSON.parse(localStorage.getItem('k_wave_care_mood_logs')) || [];
        DOM.moodHistoryList.innerHTML = '';

        if (moodsLog.length === 0) {
            DOM.moodHistoryList.innerHTML = `<li class="empty-state">아직 기록한 기분이 없습니다.</li>`;
            return;
        }

        moodsLog.forEach(log => {
            const li = document.createElement('li');
            li.innerHTML = `
                <span class="emoji-text">${log.emoji} ${log.name}</span>
                <span class="date">${log.date}</span>
            `;
            DOM.moodHistoryList.appendChild(li);
        });
    }

    // 10. BREATHE BUBBLE MACHINE (Full page & mini widget controllers)
    
    // Mini Sidebar Breathe Trigger: switches to the main tab and starts guide
    DOM.miniBreatheBtn.addEventListener('click', () => {
        switchView('breathe');
        startBreatheTraining();
    });

    // Mini Bubble visual loop for dashboard decoration
    let miniTimer = 0;
    setInterval(() => {
        if (state.currentView !== 'dashboard') return;
        miniTimer += 1;
        // Simple 4-4 loop for mini-bubble breathing animation
        if (miniTimer % 8 < 4) {
            DOM.miniBubble.className = 'mini-bubble inhale';
            DOM.miniBubbleText.textContent = '들이쉬기';
        } else {
            DOM.miniBubble.className = 'mini-bubble exhale';
            DOM.miniBubbleText.textContent = '내쉬기';
        }
    }, 1000);

    // Full breathe config page selectors
    let breatheParams = { inhale: 4, hold: 4, exhale: 4, rest: 4 };

    DOM.presetBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            DOM.presetBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            breatheParams = {
                inhale: parseInt(btn.getAttribute('data-inhale'), 10),
                hold: parseInt(btn.getAttribute('data-hold'), 10),
                exhale: parseInt(btn.getAttribute('data-exhale'), 10),
                rest: parseInt(btn.getAttribute('data-rest'), 10)
            };
            
            stopBreatheTraining();
            DOM.breatheTimerText.textContent = breatheParams.inhale;
            DOM.breatheStatusText.textContent = '대기';
            DOM.breatheTipText.textContent = '선택한 기법에 맞춘 호흡법이 시작됩니다.';
        });
    });

    DOM.breatheStartBtn.addEventListener('click', () => {
        if (state.breatheActive) {
            stopBreatheTraining();
        } else {
            startBreatheTraining();
        }
    });

    DOM.breatheStopBtn.addEventListener('click', () => {
        stopBreatheTraining();
    });

    function startBreatheTraining() {
        synth.initContext();
        synth.playChime();
        
        state.breatheActive = true;
        DOM.breatheStartBtn.textContent = '수련 정지';
        DOM.breatheStopBtn.classList.remove('hidden');
        
        runBreatheCycle('inhale');
        showToast('커스텀 호흡 훈련 가이드가 시작되었습니다.');
    }

    function stopBreatheTraining() {
        state.breatheActive = false;
        if (state.breatheInterval) {
            clearInterval(state.breatheInterval);
            state.breatheInterval = null;
        }
        DOM.breatheStartBtn.textContent = '가이드 시작';
        DOM.breatheStopBtn.classList.add('hidden');
        DOM.mainBubble.className = 'main-breathe-bubble';
        DOM.breatheStatusText.textContent = '준비';
        DOM.breatheTimerText.textContent = '4';
        
        // Also update mini widget on sidebar
        DOM.miniBubble.className = 'mini-bubble';
    }

    function runBreatheCycle(step) {
        if (!state.breatheActive) return;
        
        state.breatheCycleStep = step;
        let duration = breatheParams[step];

        // If step has 0 seconds (e.g. holds in equal breathing), jump to next step
        if (duration === 0) {
            const nextStep = getNextBreatheStep(step);
            runBreatheCycle(nextStep);
            return;
        }

        // Apply classes to main visual bubble
        DOM.mainBubble.className = `main-breathe-bubble ${step}`;
        
        let label = '들이마시기';
        if (step === 'inhale') {
            label = '숨을 깊게 들이마시세요';
            synth.setVolume('wave', 40);
        } else if (step === 'hold') {
            label = '잠시 숨을 멈추세요';
        } else if (step === 'exhale') {
            label = '?앷퉴吏 泥쒖쿇??諭됱쑝?몄슂';
            synth.setVolume('wave', 15);
        } else if (step === 'rest') {
            label = '편하게 머무르세요';
        }
        DOM.breatheStatusText.textContent = label;
        DOM.breatheTimerText.textContent = duration;

        if (state.breatheInterval) clearInterval(state.breatheInterval);

        state.breatheInterval = setInterval(() => {
            duration -= 1;
            DOM.breatheTimerText.textContent = duration;

            if (duration <= 0) {
                clearInterval(state.breatheInterval);
                const nextStep = getNextBreatheStep(step);
                runBreatheCycle(nextStep);
            }
        }, 1000);
    }

    function getNextBreatheStep(curr) {
        if (curr === 'inhale') return breatheParams.hold > 0 ? 'hold' : 'exhale';
        if (curr === 'hold') return 'exhale';
        if (curr === 'exhale') return breatheParams.rest > 0 ? 'rest' : 'inhale';
        if (curr === 'rest') return 'inhale';
        return 'inhale';
    }

    // 11. MONETIZATION & MOCK PAYMENT FLOW (Premium Gate checkout simulation)
    function openPaymentDialog(planName, price) {
        // Init AudioContext on interaction
        synth.initContext();

        state.paymentPlan = {
            name: planName,
            price: price,
            code: planName.includes('연간') ? 'annual' : planName.includes('베이직') ? 'basic' : 'lifetime'
        };

        DOM.modalPlanName.textContent = state.paymentPlan.name;
        DOM.modalPlanPrice.textContent = Number(state.paymentPlan.price).toLocaleString();
        DOM.simModalPrice.textContent = `${Number(state.paymentPlan.price).toLocaleString()}원`;

        DOM.paymentModal.classList.remove('hidden');
    }

    function closePaymentDialog() {
        DOM.paymentModal.classList.add('hidden');
    }

    // Connect pricing grid buttons
    const pricingBuyBtns = document.querySelectorAll('.signup-plan-btn');
    pricingBuyBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const plan = btn.getAttribute('data-plan');
            const price = parseInt(btn.getAttribute('data-price'), 10);
            openPaymentDialog(plan, price);
        });
    });

    DOM.pricingNavBtn.addEventListener('click', (e) => {
        e.preventDefault();
        switchView('pricing');
    });

    DOM.paymentModalClose.addEventListener('click', closePaymentDialog);
    DOM.paymentCancelBtn.addEventListener('click', closePaymentDialog);

    // Method selection togglers
    DOM.payMethodBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            DOM.payMethodBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const method = btn.getAttribute('data-method');
            state.paymentMethod = method;

            if (method === 'toss' || method === 'kakao') {
                DOM.simplePayForm.classList.remove('hidden');
                DOM.cardPayForm.classList.add('hidden');
            } else {
                DOM.simplePayForm.classList.add('hidden');
                DOM.cardPayForm.classList.remove('hidden');
            }
        });
    });

    DOM.paymentSubmitBtn.addEventListener('click', () => {
        // Trigger simulated submission animation
        DOM.paymentSubmitBtn.disabled = true;
        DOM.paymentSubmitBtn.textContent = '보안 결제 승인 요청 중...';

        setTimeout(() => {
            // Confirm transaction
            state.isPremium = true;
            localStorage.setItem('k_wave_care_is_premium', 'true');
            
            setupMembershipUI();
            closePaymentDialog();
            
            DOM.paymentSubmitBtn.disabled = false;
            DOM.paymentSubmitBtn.textContent = '안전결제 승인하기';
            
            synth.playChime();
            showToast('?몣 寃곗젣媛 ?꾨꼍?섍쾶 ?깃났?덉뒿?덈떎! K-WaveCare ?꾨━誘몄뾼 硫ㅻ쾭??沅뚰븳???곴뎄??遺?щ릺?덉뒿?덈떎.');
        }, 1500);
    });

    // YouTube modal control
    DOM.youtubeToolkitBtn.addEventListener('click', (e) => {
        e.preventDefault();
        synth.initContext();
        DOM.youtubeModal.classList.remove('hidden');
    });

    DOM.youtubeModalClose.addEventListener('click', () => {
        DOM.youtubeModal.classList.add('hidden');
    });

    DOM.copyToolkitBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-target');
            const txt = document.getElementById(targetId).textContent;
            navigator.clipboard.writeText(txt).then(() => {
                showToast('?뱥 ?띾낫 移댄뵾媛 ?대┰蹂대뱶??蹂듭궗?섏뿀?듬땲?? 梨꾨꼸???쒖슜??蹂댁꽭??');
            }).catch(err => {
                showToast('❌ 복사에 실패했습니다. 수동으로 복사해주세요.');
            });
        });
    });

    // Tiered plans modal selector click handlers
    DOM.modalPlanCards.forEach(card => {
        card.addEventListener('click', () => {
            DOM.modalPlanCards.forEach(c => c.classList.remove('active'));
            card.classList.add('active');

            const planName = card.getAttribute('data-plan');
            const price = parseInt(card.getAttribute('data-price'), 10);
            
            state.paymentPlan = {
                name: planName,
                price: price,
                code: planName.includes('연간') ? 'annual' : planName.includes('베이직') ? 'basic' : 'routine'
            };

            DOM.modalPlanName.textContent = state.paymentPlan.name;
            DOM.modalPlanPrice.textContent = Number(state.paymentPlan.price).toLocaleString();
            DOM.simModalPrice.textContent = `${Number(state.paymentPlan.price).toLocaleString()}원`;
        });
    });

    const diagnosisQuestions = [
      { title: "1) 잠들기 문제", type: "calm", desc: "잠이 드는 과정에서 불편한 점을 점검합니다.", items: [
        "잠자리에 누운 뒤 30분 이상 지나도 잠이 잘 오지 않는다.",
        "잠을 자려고 하면 오히려 생각이 많아진다.",
        "몸은 피곤한데 머리는 깨어 있는 느낌이 든다.",
        "잠이 안 올까 봐 걱정이 된다."
      ]},
      { title: "2) 자는 중에 깨는 문제", type: "deep", desc: "자는 도중 깸, 다시 잠들기 어려움 등을 확인합니다.", items: [
        "밤에 자주 깬다.",
        "한번 깨면 다시 잠들기 어렵다.",
        "새벽에 너무 일찍 깨고 다시 잠들지 못한다.",
        "자고 나도 푹 잔 느낌이 없다."
      ]},
      { title: "3) 낮 동안의 불편", type: "deep", desc: "수면 문제가 낮 시간에 어떤 영향을 주는지 확인합니다.", items: [
        "아침에 일어나도 개운하지 않다.",
        "낮에 졸리거나 멍한 느낌이 자주 든다.",
        "집중이 잘 안 된다.",
        "기억력이 떨어진 느낌이 든다.",
        "예민해지거나 짜증이 늘었다.",
        "일, 공부, 운전, 일상생활이 불편해졌다."
      ]},
      { title: "4) 생활습관 점검", type: "reset", desc: "수면에 영향을 주는 생활습관을 살펴봅니다.", items: [
        "잠자는 시간과 일어나는 시간이 매일 다르다.",
        "밤늦게 커피, 차, 에너지음료를 마신다.",
        "자기 전 스마트폰이나 TV를 오래 본다.",
        "낮잠을 오래 잔다.",
        "밤늦게 과식하거나 야식을 먹는다.",
        "술을 마시면 잠이 더 잘 온다고 생각한다.",
        "교대근무 또는 밤낮이 바뀐 생활을 한다."
      ]},
      { title: "5) 몸의 불편 점검", type: "recovery", desc: "통증, 호흡, 야간뇨 등 몸의 불편이 수면에 영향을 주는지 확인합니다.", items: [
        "통증 때문에 자다가 깬다.",
        "속쓰림이나 역류 증상 때문에 눕기 힘들다.",
        "코막힘, 기침, 숨찬 느낌 때문에 잠이 방해된다.",
        "밤에 소변 때문에 자주 깬다.",
        "다리가 불편하거나 가만히 두기 힘들어 잠들기 어렵다."
      ]},
      { title: "6) 수면무호흡 의심 신호", type: "caution", desc: "코골이, 숨멈춤, 낮 졸림 등 주요 신호를 확인합니다.", items: [
        "코를 심하게 곤다는 말을 자주 듣는다.",
        "자는 중에 숨이 멈춘다는 이야기를 들었다.",
        "자다가 컥컥거리거나 헐떡이며 깬 적이 있다.",
        "아침에 두통이 있다.",
        "오래 자도 피곤하다.",
        "낮에 졸림이 심하다.",
        "밤에 화장실을 자주 간다."
      ]},
      { title: "7) 마음 상태 점검", type: "calm", desc: "걱정, 불안, 우울감이 수면에 미치는 영향을 확인합니다.", items: [
        "걱정이 많아서 잠들기 어렵다.",
        "불안하거나 가슴이 두근거려 잠이 깨곤 한다.",
        "우울감 때문에 잠이 많아지거나 반대로 잠이 줄었다.",
        "잠 문제 때문에 더 불안해진다."
      ]}
    ];

    function renderDiagnosisQuestions() {
        if (!DOM.diagForm) return;
        DOM.diagForm.innerHTML = '';
        
        diagnosisQuestions.forEach((section, sIdx) => {
            const catDiv = document.createElement('div');
            catDiv.style.marginBottom = '2rem';
            catDiv.style.background = 'rgba(255,255,255,0.02)';
            catDiv.style.border = '1px solid rgba(255,255,255,0.05)';
            catDiv.style.borderRadius = '12px';
            catDiv.style.padding = '1.5rem';

            catDiv.innerHTML = `
                <h4 style="color: #6c5ce7; margin-bottom: 0.5rem; font-size: 1.1rem;">${section.title}</h4>
                <p style="color: #8f94b5; margin-bottom: 1.5rem; font-size: 0.9rem;">${section.desc}</p>
            `;
            
            section.items.forEach((item, iIdx) => {
                const label = document.createElement('label');
                label.style.display = 'flex';
                label.style.alignItems = 'flex-start';
                label.style.gap = '12px';
                label.style.marginBottom = '1rem';
                label.style.cursor = 'pointer';
                
                const input = document.createElement('input');
                input.type = 'checkbox';
                input.name = `check_${sIdx}_${iIdx}`;
                input.dataset.type = section.type;
                input.style.marginTop = '4px';
                input.style.accentColor = '#6c5ce7';
                input.style.width = '18px';
                input.style.height = '18px';
                input.style.flexShrink = '0';
                
                const span = document.createElement('span');
                span.style.color = '#e2e4f0';
                span.style.fontSize = '0.95rem';
                span.style.lineHeight = '1.4';
                span.textContent = item;
                
                label.appendChild(input);
                label.appendChild(span);
                catDiv.appendChild(label);
            });
            DOM.diagForm.appendChild(catDiv);
        });

        const submitBtn = document.createElement('button');
        submitBtn.type = 'submit';
        submitBtn.className = 'btn btn-primary';
        submitBtn.style.width = '100%';
        submitBtn.style.padding = '1rem';
        submitBtn.style.fontSize = '1.1rem';
        submitBtn.style.marginTop = '1rem';
        submitBtn.textContent = '점검 결과 분석하기';
        DOM.diagForm.appendChild(submitBtn);
    }

    if (DOM.diagForm) {
        DOM.diagForm.addEventListener('submit', (e) => {
            e.preventDefault();
            
            const checkboxes = Array.from(DOM.diagForm.querySelectorAll('input[type="checkbox"]'));
            const checkedBoxes = checkboxes.filter(box => box.checked);
            const total = checkedBoxes.length;

            const counts = { calm: 0, deep: 0, reset: 0, recovery: 0, caution: 0 };
            checkedBoxes.forEach(box => {
                if (counts[box.dataset.type] !== undefined) {
                    counts[box.dataset.type]++;
                }
            });

            let recommendedType = 'Calm'; // default
            let resultDesc = '';

            if (total > 0) {
                if (counts.caution >= 2) {
                    recommendedType = 'Deep';
                    resultDesc = '코골이, 숨멈춤, 낮 졸림과 관련된 항목이 함께 보입니다. 웰니스 루틴(Sleep Deep)과 별개로 전문가 상담이 필요할 수 있습니다.';
                } else if (counts.reset >= counts.calm && counts.reset >= counts.deep) {
                    recommendedType = 'Care';
                    resultDesc = '생활습관 영향이 큰 수면 불균형 패턴이 보입니다. 저녁 루틴을 정리하는 Daily Care 프로그램을 먼저 추천드립니다.';
                } else if (counts.deep >= counts.calm) {
                    recommendedType = 'Deep';
                    resultDesc = '자주 깨거나 깊게 쉬지 못하는 수면 패턴이 보입니다. Sleep Deep 프로그램을 먼저 확인해보세요.';
                } else {
                    recommendedType = 'Calm';
                    resultDesc = '긴장과 걱정이 많은 밤형 수면 패턴이 보입니다. Sleep Calm 프로그램을 먼저 추천드립니다.';
                }

                if (total >= 8 && counts.caution < 2) {
                    resultDesc += ' 체크된 항목이 많으므로 생활습관과 몸의 불편 원인을 함께 살펴보시는 것이 좋습니다.';
                }
            } else {
                resultDesc = '선택된 항목이 없어 기본 프로그램(Sleep Calm)이 추천됩니다.';
            }

            state.diagnosedType = recommendedType;
            saveState();

            if (DOM.diagnoseCheckCount) {
                DOM.diagnoseCheckCount.textContent = total;
            }
            if (DOM.diagnoseResultDesc) {
                DOM.diagnoseResultDesc.textContent = resultDesc;
            }
            
            alert(`점검 완료!\n${resultDesc}\n관련된 챌린지와 명상 콘텐츠가 추천됩니다.`);
            
            displayDiagnosisResult();
            renderChallengeTimeline();
            
            if (DOM.diagResultSection) {
                DOM.diagResultSection.scrollIntoView({ behavior: 'smooth' });
            }
        });
    }

    if (DOM.diagnoseResetBtn) {
        DOM.diagnoseResetBtn.addEventListener('click', () => {
            if (confirm('점검 결과를 초기화하고 다시 진행하시겠습니까? (챌린지 진행도 초기화됨)')) {
                state.diagnosedType = null;
                state.challengeProgress = {};
                saveState();
                
                if (DOM.diagSection) DOM.diagSection.style.display = 'block';
                if (DOM.diagResultSection) {
                    DOM.diagResultSection.classList.add('hidden');
                    DOM.diagResultSection.style.display = 'none';
                }
                
                DOM.diagForm.reset();
                renderChallengeTimeline();
            }
        });
    }

    if (DOM.activateChallengeBtn) {
        DOM.activateChallengeBtn.addEventListener('click', () => {
            if (typeof switchView === 'function') {
                switchView('challenge');
            }
        });
    }

    function displayDiagnosisResult() {
        if (!state.diagnosedType) return;
        
        if (DOM.diagResultSection) {
            DOM.diagResultSection.classList.remove('hidden');
            DOM.diagResultSection.style.display = 'block';
        }
        
        const typeInfo = {
            'Calm': 'Sleep Calm (입면 및 긴장 완화 유형)',
            'Deep': 'Sleep Deep (수면 유지 및 깊은 잠 유형)',
            'Care': 'Daily Care (주간 피로 및 스트레스 유형)'
        };
        
        if (DOM.resultTypeText) DOM.resultTypeText.textContent = typeInfo[state.diagnosedType];
    }

    // 12. CHALLENGE SYSTEM
    const challenges = {
        'Calm': {
            title: '입면 개선 7일 챌린지',
            days: [
                { day: 1, title: '호흡으로 긴장 풀기 (5분)', desc: '자기 전 짧은 호흡 명상' },
                { day: 2, title: '바디스캔 명상 (10분)', desc: '몸의 긴장 내려놓기' },
                { day: 3, title: '따뜻한 우유 한잔 & 클래식', desc: 'ASMR 믹서로 클래식+벽난로 조화' },
                { day: 4, title: '수면 환경 어둡게 하기', desc: '조명 낮추기' },
                { day: 5, title: '오늘 하루 돌아보기 명상', desc: '감사한 일 떠올리기' },
                { day: 6, title: '디지털 디톡스 (취침 1시간 전)', desc: '스마트폰 멀리하기' },
                { day: 7, title: '가벼운 스트레칭', desc: '이완된 몸으로 잠들기' }
            ]
        },
        'Deep': {
            title: '깊은 수면 7일 챌린지',
            days: [
                { day: 1, title: '수면 유도 ASMR (빗소리)', desc: '일정 시간 청취 후 수면' },
                { day: 2, title: '낮 시간 햇빛 쬐기 (15분)', desc: '멜라토닌 분비 촉진' },
                { day: 3, title: '저녁 카페인 피하기', desc: '물이나 허브티로 대체' },
                { day: 4, title: '취침 전 반신욕/족욕', desc: '체온 조절을 통한 깊은 잠' },
                { day: 5, title: '수면 스토리 청취', desc: '스토리텔링과 함께 잠들기' },
                { day: 6, title: '일정한 수면 시간 지키기', desc: '수면 리듬 맞추기' },
                { day: 7, title: '내면의 바다 명상 (15분)', desc: '깊은 무의식 이완' }
            ]
        },
        'Care': {
            title: '데일리 스트레스 케어 7일',
            days: [
                { day: 1, title: '아침 기상 후 물 한잔', desc: '상쾌한 시작' },
                { day: 2, title: '점심시간 10분 산책', desc: '싱잉볼 사운드 들으며 걷기' },
                { day: 3, title: '업무/학습 중 5분 눈 감기', desc: '시각적 피로 회복' },
                { day: 4, title: '나만의 공간에서 명상', desc: '숲소리+새소리 청취' },
                { day: 5, title: '감사 일기 1줄 쓰기', desc: '긍정적인 마음 가지기' },
                { day: 6, title: '저녁 가벼운 요가', desc: '굳은 몸 풀기' },
                { day: 7, title: '마음챙김 명상 (데일리)', desc: '감정의 파도 바라보기' }
            ]
        }
    };

    function renderChallengeTimeline() {
        if (!DOM.challengeDaysContainer) return;
        DOM.challengeDaysContainer.innerHTML = '';
        
        const type = state.diagnosedType || 'Calm';
        if (!challenges[type]) {
            DOM.challengeDaysContainer.innerHTML = '<div style="color:#8f94b5; padding: 2rem; text-align:center;">챌린지 정보를 불러올 수 없습니다.</div>';
            if (DOM.challengeProgressBar) DOM.challengeProgressBar.style.width = '0%';
            if (DOM.challengeProgressText) DOM.challengeProgressText.textContent = '0%';
            return;
        }

        const data = challenges[type];
        
        let completedCount = 0;

        data.days.forEach(dayInfo => {
            const cardKey = `${type}-${dayInfo.day}`;
            const isCompleted = state.challengeProgress[cardKey] === true;
            if (isCompleted) completedCount++;

            const dayCard = document.createElement('div');
            dayCard.className = `challenge-day-card ${dayInfo.day === 1 ? 'active-day' : ''}`;
            dayCard.id = `challenge-day-${dayInfo.day}`;

            let lockOverlayHtml = '';
            if (!state.isPremium && dayInfo.day > 1) {
                lockOverlayHtml = `
                    <div class="premium-locked-overlay">
                        <div class="lock-crown">
                            <i class="fas fa-crown"></i>
                        </div>
                        <div class="lock-text">프리미엄 전용 코스</div>
                        <p class="lock-subtext">7일 챌린지를 계속하려면 프리미엄으로 업그레이드하세요.</p>
                        <button class="unlock-btn" onclick="document.getElementById('premium-modal').classList.remove('hidden')">업그레이드</button>
                    </div>
                `;
            }

            dayCard.innerHTML = `
                <div class="challenge-day-header">
                    <div class="day-number">DAY ${dayInfo.day}</div>
                    <div class="day-title">${dayInfo.title}</div>
                    <div class="day-desc">${dayInfo.desc}</div>
                </div>
                <div class="challenge-check-items">
                    <label class="challenge-check-item-label">
                        <input type="checkbox" id="chk-${type}-${dayInfo.day}" data-day="${dayInfo.day}" ${isCompleted ? 'checked' : ''} ${(!state.isPremium && dayInfo.day > 1) ? 'disabled' : ''}>
                        <span>오늘의 목표 완료하기</span>
                    </label>
                </div>
                ${lockOverlayHtml}
            `;
            DOM.challengeDaysContainer.appendChild(dayCard);
            
            const chkBox = dayCard.querySelector(`#chk-${type}-${dayInfo.day}`);
            if (chkBox) {
                chkBox.addEventListener('change', (e) => {
                    if (!state.isPremium && dayInfo.day > 1) {
                        e.preventDefault();
                        e.target.checked = false;
                        DOM.premiumModal.classList.remove('hidden');
                        return;
                    }
                    state.challengeProgress[cardKey] = e.target.checked;
                    recalculateChallengeProgress();
                    
                    if (e.target.checked) {
                        showToast(`🎉 DAY ${dayInfo.day} 미션 완료! 훌륭합니다.`);
                    }
                });
            }
        });

        recalculateChallengeProgress();
    }

    function recalculateChallengeProgress() {
        const type = state.diagnosedType;
        if (!type) return;

        let completedCount = 0;
        for (let d = 1; d <= 7; d++) {
            if (state.challengeProgress[`${type}-${d}`] === true) {
                completedCount++;
            }
        }

        updateChallengeProgressUI(completedCount, 7);
    }

    function updateChallengeProgressUI(completed, total) {
        const percent = Math.round((completed / total) * 100);
        if (DOM.challengeProgressBar) DOM.challengeProgressBar.style.width = `${percent}%`;
        
        let labelText = `미작성 (${completed}/${total} 완료)`;
        if (completed > 0) {
            labelText = `진행 중 (${completed}/${total} 완료 - ${percent}%)`;
        }
        if (completed === total) {
            labelText = `🎉 7일 완성! 수고하셨습니다! (${completed}/${total})`;
        }
        if (DOM.challengeProgressText) DOM.challengeProgressText.textContent = labelText;
    }

    // 12. TOAST SYSTEM NOTIFICATION
    function showToast(message) {
        if (!DOM.toast) return;
        DOM.toast.textContent = message;
        DOM.toast.classList.add('show');
        setTimeout(() => {
            DOM.toast.classList.remove('show');
        }, 3000);
    }

    // 12. SLEEP VIDEO & PLAYER SECTION
    let currentVideoSource = 'local';
    let currentVideoLang = 'ko';
    let currentYtTypeFilter = 'all';
    let currentYtDurationFilter = 'all';
    let videoStartTime = 0;
    let activePlayingVideo = null;

    const youtubeVideos = [
        // Sleep Calm
        {
            id: 'yt-calm-3',
            type: 'Calm',
            duration: 3,
            title: '3분 입면 유도 호흡 테라피 (Calm)',
            desc: '뇌파를 진정시키고 긴장을 낮추는 짧고 굵은 초간단 수면 명상 호흡 가이드입니다.',
            youtubeId: 'weP18wU1dUI',
            isPremiumOnly: false,
            local: {
                ko: {
                    video: 'videos/Sleep Calm/한글 영상 Sleep Calm/한글 영상/Sleep Calm 3 한글.mp4',
                    thumb: 'videos/Sleep Calm/한글 영상 Sleep Calm/한글 썸네일/Sleep Calm 3분 한글.png'
                },
                en: {
                    video: 'videos/Sleep Calm/영문 영상 Sleep Calm/영문 영상/Sleep Calm 3 영문.mp4',
                    thumb: 'videos/Sleep Calm/영문 영상 Sleep Calm/영문 썸네일/Sleep Calm 3분 영문 썸네일.png'
                }
            }
        },
        {
            id: 'yt-calm-30',
            type: 'Calm',
            duration: 30,
            title: '30분 마음 충전 입면 음악 (Calm)',
            desc: '복잡한 생각을 지우고 온화하게 수면의 문턱으로 향하게 돕는 차분한 수면 테라피 음악.',
            youtubeId: 'yIQd2XS-3x0',
            isPremiumOnly: true,
            local: {
                ko: {
                    video: 'videos/Sleep Calm/한글 영상 Sleep Calm/한글 영상/Sleep Calm 30 한.mp4',
                    thumb: 'videos/Sleep Calm/한글 영상 Sleep Calm/한글 썸네일/Sleep Calm 30분 한글.png'
                },
                en: {
                    video: 'videos/Sleep Calm/영문 영상 Sleep Calm/영문 영상/Sleep Calm 30 영문.mp4',
                    thumb: 'videos/Sleep Calm/영문 영상 Sleep Calm/영문 썸네일/Sleep Calm 30분 영문 썸네일.png'
                }
            }
        },
        {
            id: 'yt-calm-60',
            type: 'Calm',
            duration: 60,
            title: '60분 평온한 수면 공간 사운드 (Calm)',
            desc: '온몸의 근육을 이완시키며 머리맡을 아늑하게 채워주는 깊은 평온의 사운드스케이프.',
            youtubeId: '77ZozI0rw7w',
            isPremiumOnly: true,
            local: {
                ko: {
                    video: 'videos/Sleep Calm/한글 영상 Sleep Calm/한글 영상/Sleep Calm 60 한글.mp4',
                    thumb: 'videos/Sleep Calm/한글 영상 Sleep Calm/한글 썸네일/Sleep Calm 1시간한글.png'
                },
                en: {
                    video: 'videos/Sleep Calm/영문 영상 Sleep Calm/영문 영상/Sleep Calm 60 영문.mp4',
                    thumb: 'videos/Sleep Calm/영문 영상 Sleep Calm/영문 썸네일/Sleep Calm 1시간 영문 썸네일.png'
                }
            }
        },
        {
            id: 'yt-calm-180',
            type: 'Calm',
            duration: 180,
            title: '180분 깊은 밤을 위한 입면 가이드 (Calm)',
            desc: '밤새 뒤척이지 않고 잔잔한 바다 위에 누운 듯 완전한 정신적 릴렉싱을 돕는 긴 수면 음악.',
            youtubeId: '1XPszdi-x3M',
            isPremiumOnly: true,
            local: {
                ko: {
                    video: 'videos/Sleep Calm/한글 영상 Sleep Calm/한글 영상/Slepp Calm 180 한글.mp4',
                    thumb: 'videos/Sleep Calm/한글 영상 Sleep Calm/한글 썸네일/Sleep Calm 3시간한글.png'
                },
                en: {
                    video: 'videos/Sleep Calm/영문 영상 Sleep Calm/영문 영상/Sleep Calm 180 영문.mp4',
                    thumb: 'videos/Sleep Calm/영문 영상 Sleep Calm/영문 썸네일/Sleep Calm 3시간 영문 썸네일.png'
                }
            }
        },
        // Sleep Deep
        {
            id: 'yt-deep-3',
            type: 'Deep',
            duration: 3,
            title: '3분 숙면 진입 뇌이완 훈련 (Deep)',
            desc: '불면과 얕은 수면을 극복하기 위해 대뇌의 긴장을 빠르게 해소하는 수면 뇌파 활성 가이드.',
            youtubeId: 's1-gEa6eIQA',
            isPremiumOnly: false,
            local: {
                ko: {
                    video: 'videos/Sleep Deep/한글영상 Sleep Deep/영상/Sleep Deep 3분 한글.mp4',
                    thumb: 'videos/Sleep Deep/한글영상 Sleep Deep/썸네일/Sleep Deep 3분 한글 썸네일.png'
                },
                en: {
                    video: 'videos/Sleep Deep/영문영상 Sleep Deep/영상/Sleep Deep 3분 영문.mp4',
                    thumb: 'videos/Sleep Deep/영문영상 Sleep Deep/썸네일/Sleep Deep 3분 영문 썸네일.png'
                }
            }
        },
        {
            id: 'yt-deep-30',
            type: 'Deep',
            duration: 30,
            title: '30분 델타파 유도 정밀 숙면 (Deep)',
            desc: '중간에 깨지 않고 깊은 비렘(Non-REM) 수면 단계를 길게 유지하도록 돕는 숙면 유도 오디오.',
            youtubeId: '2O7K109e2RM',
            isPremiumOnly: true,
            local: {
                ko: {
                    video: 'videos/Sleep Deep/한글영상 Sleep Deep/영상/Sleep Deep 30분 한글.mp4',
                    thumb: 'videos/Sleep Deep/한글영상 Sleep Deep/썸네일/Sleep Deep 30분 한글 썸네일.png'
                },
                en: {
                    video: 'videos/Sleep Deep/영문영상 Sleep Deep/영상/Sleep Deep 30분 영문.mp4',
                    thumb: 'videos/Sleep Deep/영문영상 Sleep Deep/썸네일/Sleep Deep 30분 영문 썸네일.png'
                }
            }
        },
        {
            id: 'yt-deep-60',
            type: 'Deep',
            duration: 60,
            title: '60분 숙면 오프라인 사운드스케이프 (Deep)',
            desc: '밤새 깊은 수면 상태를 견고히 지키는 대자연의 청아한 바람과 깊은 울림의 테라피.',
            youtubeId: '9e1M4yFw184',
            isPremiumOnly: true,
            local: {
                ko: {
                    video: 'videos/Sleep Deep/한글영상 Sleep Deep/영상/Sleep Deep 1시간 한글.mp4',
                    thumb: 'videos/Sleep Deep/한글영상 Sleep Deep/썸네일/Sleep Deep 60분 한글 썸네일.png'
                },
                en: {
                    video: 'videos/Sleep Deep/영문영상 Sleep Deep/영상/Sleep Deep 1시간 영문.mp4',
                    thumb: 'videos/Sleep Deep/영문영상 Sleep Deep/썸네일/Sleep Deep 60분 영문 썸네일.png'
                }
            }
        },
        {
            id: 'yt-deep-180',
            type: 'Deep',
            duration: 180,
            title: '180분 무의식 힐링 델타파 수면 (Deep)',
            desc: '자고 일어나도 개운하지 않은 현대인을 위해 깊은 숙면 세포를 리프레시해 주는 명품 음악.',
            youtubeId: '3jK26q4jGq8',
            isPremiumOnly: true,
            local: {
                ko: {
                    video: 'videos/Sleep Deep/한글영상 Sleep Deep/영상/Sleep Deep 3시간 한글.mp4',
                    thumb: 'videos/Sleep Deep/한글영상 Sleep Deep/썸네일/Sleep Deep 180분 한글 썸네일.png'
                },
                en: {
                    video: 'videos/Sleep Deep/영문영상 Sleep Deep/영상/Sleep Deep 3시간.mp4',
                    thumb: 'videos/Sleep Deep/영문영상 Sleep Deep/썸네일/Sleep Deep 180분 영문 썸네일.png'
                }
            }
        },
        // Sleep Reset
        {
            id: 'yt-reset-3',
            type: 'Reset',
            duration: 3,
            title: '3분 아침 생체 시계 바이오리셋 (Reset)',
            desc: '불규칙한 수면 패턴과 주야간 교대 근무로 꼬여버린 수면 리듬을 바로잡는 단기 가이드.',
            youtubeId: '8LhH5ZgD-qQ',
            isPremiumOnly: false,
            local: {
                ko: {
                    video: 'videos/Sleep Reset/Sleep Rset 한글 영상/Sleep Reset 3 한글 .mp4',
                    thumb: 'videos/Sleep Reset/Sleep Reet 한글 썸네일/Sleep  Rest 3분 한글.png'
                },
                en: {
                    video: 'videos/Sleep Reset/Sleep Rest 영문 영상/Slepp Reset 3 영문.mp4',
                    thumb: 'videos/Sleep Reset/Sleep Rest 영문 썸네일/3분 Sleep Reset 영문.png'
                }
            }
        },
        {
            id: 'yt-reset-30',
            type: 'Reset',
            duration: 30,
            title: '30분 수면 사이클 교정 루틴 (Reset)',
            desc: '불규칙한 취침-기상 패턴을 바로 잡아 건강한 수면 리듬을 되찾도록 돕는 오디오 가이드.',
            youtubeId: 'a1yV8sWp06M',
            isPremiumOnly: true,
            local: {
                ko: {
                    video: 'videos/Sleep Reset/Sleep Rset 한글 영상/Sleep Reset 30 한글.mp4',
                    thumb: 'videos/Sleep Reset/Sleep Reet 한글 썸네일/Sleep  Rest 30분 한글.png'
                },
                en: {
                    video: 'videos/Sleep Reset/Sleep Rest 영문 영상/Slepp Reset 30 영문.mp4',
                    thumb: 'videos/Sleep Reset/Sleep Rest 영문 썸네일/30분 Sleep Reset 영문.png'
                }
            }
        },
        {
            id: 'yt-reset-60',
            type: 'Reset',
            duration: 60,
            title: '60분 바이오사이클 회복 테라피 (Reset)',
            desc: '스트레스로 헝클어진 자율신경계 수면-각성 주기를 자연스럽게 되돌려 놓는 명상음.',
            youtubeId: '5qap5aO4i9A',
            isPremiumOnly: true,
            local: {
                ko: {
                    video: 'videos/Sleep Reset/Sleep Rset 한글 영상/Sleep Reset 60 한글.mp4',
                    thumb: 'videos/Sleep Reset/Sleep Reet 한글 썸네일/Sleep  Rest 1시간 한글.png'
                },
                en: {
                    video: 'videos/Sleep Reset/Sleep Rest 영문 영상/Sleep Reset 60 영문.mp4',
                    thumb: 'videos/Sleep Reset/Sleep Rest 영문 썸네일/1시간 Sleep Reset 영문.png'
                }
            }
        },
        {
            id: 'yt-reset-180',
            type: 'Reset',
            duration: 180,
            title: '180분 아침 햇살을 닮은 수면 회복 (Reset)',
            desc: '충분한 휴식을 취하지 못한 몸의 피로를 지우고 깊은 수면 시너지를 복원하는 최고의 힐링 음악.',
            youtubeId: 'W6a9S_rLsk8',
            isPremiumOnly: true,
            local: {
                ko: {
                    video: 'videos/Sleep Reset/Sleep Rset 한글 영상/Sleep Reset 180 한글.mp4',
                    thumb: 'videos/Sleep Reset/Sleep Reet 한글 썸네일/Sleep  Rest 3시간 한글.png'
                },
                en: {
                    video: 'videos/Sleep Reset/Sleep Rest 영문 영상/Sleep Reset 180 영문.mp4',
                    thumb: 'videos/Sleep Reset/Sleep Rest 영문 썸네일/3시간 Sleep Reset 영문.png'
                }
            }
        }
    ];

    // Render Local Video Cards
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
                    <p>선택하신 조건에 부합하는 명상 영상이 없습니다. 다른 필터를 선택해 보세요.</p>
                </div>
            `;
            return;
        }

        filtered.forEach(video => {
            const card = document.createElement('div');
            const isLocked = !state.isPremium && video.isPremiumOnly;
            
            card.className = `content-card ${isLocked ? 'premium-locked' : ''}`;
            
            // Always use local thumbnails
            const imageUrl = currentVideoLang === 'ko' ? video.local.ko.thumb : video.local.en.thumb;

            let imageHtml = `
                <div class="card-image" style="background-image: url('${imageUrl}'); height: 140px; background-size: cover; background-position: center; position: relative;">
                    <span class="badge duration" style="position: absolute; bottom: 0.75rem; right: 0.75rem; background: rgba(0, 0, 0, 0.6); backdrop-filter: blur(5px); color: white; padding: 0.15rem 0.5rem; border-radius: 4px; font-size: 0.7rem; font-weight: 500;">${video.duration}분</span>
            `;
            
            if (isLocked) {
                imageHtml += `
                    <div class="yt-card-lock-badge">
                        <span class="lock-icon">👑</span>
                        <span class="lock-text">Premium 전용</span>
                        <span class="lock-action">결제 후 재생</span>
                    </div>
                `;
            }
            imageHtml += `</div>`;

            const displayTitle = video.title;

            const actionText = isLocked 
                ? '잠금 해제 & 재생 →' 
                : '▶ 비디오 재생하기 →';

            const detailsHtml = `
                <div class="card-details" style="padding: 1rem;">
                    <span class="brand-sub" style="font-size:0.7rem; color:#00b4d8; font-weight:700; display:block; letter-spacing: 1px; text-transform: uppercase;">Sleep ${video.type}</span>
                    <h4 style="margin-top: 0.2rem; margin-bottom: 0.4rem; font-size: 1rem; color: #fff; font-weight: 600;">${displayTitle}</h4>
                    <p style="font-size:0.8rem; color:#8f94b5; line-height:1.4; margin-bottom: 0.5rem;">${video.desc}</p>
                    <button class="btn btn-text yt-play-action-btn" data-id="${video.id}" style="font-size: 0.8rem; color: #00b4d8; font-weight:600; background: none; border: none; cursor: pointer; padding: 0;">
                        ${actionText}
                    </button>
                </div>
            `;
            
            card.innerHTML = imageHtml + detailsHtml;

            card.addEventListener('click', () => {
                if (isLocked) {
                    openPaymentDialog(`수면 테라피 - ${video.title}`, 59000);
                } else {
                    playLocalVideo(video);
                }
            });

            DOM.ytVideosGrid.appendChild(card);
        });
    }

    // Play Local Video in App Modal
    function playLocalVideo(video) {
        if (!DOM.videoPlayerModal) return;

        // Reset elements
        if (DOM.videoIframe) DOM.videoIframe.src = '';
        if (DOM.videoIframe) DOM.videoIframe.classList.add('hidden');
        if (DOM.videoLocal) {
            DOM.videoLocal.src = '';
            DOM.videoLocal.style.display = 'none';
        }

        const displayTitle = currentVideoLang === 'ko' 
            ? `${video.duration}분 ${video.type} 세션` 
            : `${video.duration}m ${video.type} Session`;

        if (DOM.videoModalCategory) DOM.videoModalCategory.textContent = `Sleep ${video.type} | ${video.duration}분 명상`;
        if (DOM.videoModalTitle) DOM.videoModalTitle.textContent = displayTitle;

        if (DOM.videoLocal) {
            const localVideoPath = currentVideoLang === 'ko' ? video.local.ko.video : video.local.en.video;
            DOM.videoLocal.src = localVideoPath;
            DOM.videoLocal.style.display = 'block';
            DOM.videoLocal.load();
            DOM.videoLocal.play().catch(err => {
                console.error("Local video play failed:", err);
            });
            showToast(`💻 로컬 비디오 '${displayTitle}'를 재생합니다. 우측 믹서의 자연소리와 조합해 보세요!`);
        }

        DOM.videoPlayerModal.classList.remove('hidden');
        
        videoStartTime = Date.now();
        activePlayingVideo = video;
    }

    // Stop Video
    function stopVideoPlayback() {
        if (!DOM.videoPlayerModal) return;

        if (activePlayingVideo && videoStartTime > 0) {
            const elapsedMs = Date.now() - videoStartTime;
            const elapsedMinutes = Math.round(elapsedMs / 60000);
            
            if (elapsedMinutes > 0) {
                state.userStats.minutes += elapsedMinutes;
                state.userStats.sessions += 1;
                saveStats();
                updateStatsUI();
                showToast(`🧘 수면 영상 시청 통계가 기록되었습니다: +${elapsedMinutes}분 (+1 세션)`);
            }
        }

        if (DOM.videoIframe) DOM.videoIframe.src = '';
        if (DOM.videoLocal) {
            DOM.videoLocal.pause();
            DOM.videoLocal.src = '';
            DOM.videoLocal.style.display = 'none';
        }

        DOM.videoPlayerModal.classList.add('hidden');
        activePlayingVideo = null;
        videoStartTime = 0;
    }

    // Setup Video Filter UI Events
    function setupYoutubeFilters() {
        if (DOM.ytFilterType) {
            DOM.ytFilterType.querySelectorAll('.filter-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    DOM.ytFilterType.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    currentYtTypeFilter = btn.getAttribute('data-type');
                    renderYoutubeVideos();
                });
            });
        }

        if (DOM.ytFilterDuration) {
            DOM.ytFilterDuration.querySelectorAll('.filter-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    DOM.ytFilterDuration.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    currentYtDurationFilter = btn.getAttribute('data-duration');
                    renderYoutubeVideos();
                });
            });
        }

        // Language toggle setup
        if (DOM.videoLangToggle) {
            DOM.videoLangToggle.querySelectorAll('.setting-toggle-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    DOM.videoLangToggle.querySelectorAll('.setting-toggle-btn').forEach(b => {
                        b.classList.remove('active');
                        b.style.color = '#8f94b5';
                    });
                    btn.classList.add('active');
                    btn.style.color = '#fff';
                    currentVideoLang = btn.getAttribute('data-lang');
                    renderYoutubeVideos();
                });
            });
        }

        // Video modal close button
        if (DOM.videoModalClose) {
            DOM.videoModalClose.addEventListener('click', stopVideoPlayback);
        }

        // Stop button in modal footer
        const stopBtn = document.getElementById('video-btn-stop');
        if (stopBtn) {
            stopBtn.addEventListener('click', stopVideoPlayback);
        }

        // Click outside modal to close
        if (DOM.videoPlayerModal) {
            DOM.videoPlayerModal.addEventListener('click', (e) => {
                if (e.target === DOM.videoPlayerModal) {
                    stopVideoPlayback();
                }
            });
        }
    }

        // --- SIGN UP LOGIC ---
    function checkUserLoginStatus() {
        const userData = localStorage.getItem('k_wave_care_user');
        if (userData && DOM.signupNavBtn) {
            try {
                const user = JSON.parse(userData);
                DOM.signupNavBtn.textContent = user.name + '님';
                DOM.signupNavBtn.classList.remove('btn-secondary');
                DOM.signupNavBtn.classList.add('btn-primary');
                DOM.signupNavBtn.onclick = (e) => {
                    e.preventDefault();
                    if (DOM.mypageModal) {
                        if(DOM.mypageName) DOM.mypageName.textContent = user.name || '';
                        if(DOM.mypageAge) DOM.mypageAge.textContent = user.age || '';
                        if(DOM.mypageEmail) DOM.mypageEmail.textContent = user.email || '';
                        if(DOM.mypagePhone) DOM.mypagePhone.textContent = user.phone || '';
                        DOM.mypageModal.classList.remove('hidden');
                    }
                };
            } catch (e) {
                console.error('User data parsing error', e);
            }
        } else if (DOM.signupNavBtn) {
            DOM.signupNavBtn.textContent = '회원가입';
            DOM.signupNavBtn.classList.remove('btn-primary');
            DOM.signupNavBtn.classList.add('btn-secondary');
            DOM.signupNavBtn.onclick = null;
            DOM.signupNavBtn.addEventListener('click', (e) => {
                e.preventDefault();
                if (DOM.signupModal) {
                    DOM.signupModal.classList.remove('hidden');
                }
            });
        }
    }

    if (DOM.closeMypageModalBtn) {
        DOM.closeMypageModalBtn.addEventListener('click', () => {
            if (DOM.mypageModal) DOM.mypageModal.classList.add('hidden');
        });
    }

    if (DOM.mypageModal) {
        DOM.mypageModal.addEventListener('click', (e) => {
            if (e.target === DOM.mypageModal) {
                DOM.mypageModal.classList.add('hidden');
            }
        });
    }

    if (DOM.mypageLogoutBtn) {
        DOM.mypageLogoutBtn.addEventListener('click', () => {
            // Simply hide the modal and log out by resetting the button state (or clearing session info if needed)
            // For now, we will just pretend to log out by clearing the button's logged-in state.
            // Wait, standard logout means we should clear the localStorage OR have a session variable.
            // Let's clear localStorage for simplicity in this frontend-only demo, or just change UI.
            // But wait, the user asked to delete account ("회원 탈퇴"). 
            // So for logout, we can just remove 'k_wave_care_user' to signify logout.
            if (confirm('로그아웃 하시겠습니까?')) {
                localStorage.removeItem('k_wave_care_user');
                DOM.mypageModal.classList.add('hidden');
                checkUserLoginStatus();
                showToast('로그아웃 되었습니다.');
            }
        });
    }

    if (DOM.mypageDeleteBtn) {
        DOM.mypageDeleteBtn.addEventListener('click', () => {
            if (confirm('정말로 탈퇴하시겠습니까? 수면 점검 및 챌린지 기록 등 모든 정보가 삭제됩니다.')) {
                localStorage.removeItem('k_wave_care_user');
                localStorage.removeItem('k_wave_care_stats');
                localStorage.removeItem('k_wave_care_diagnosed_type');
                localStorage.removeItem('k_wave_care_challenge_progress');
                
                // Reset state
                state.diagnosedType = null;
                state.challengeProgress = {};
                saveState();
                
                DOM.mypageModal.classList.add('hidden');
                checkUserLoginStatus();
                
                // Re-render UI
                renderChallengeTimeline();
                if (DOM.diagSection) DOM.diagSection.style.display = 'block';
                if (DOM.diagResultSection) {
                    DOM.diagResultSection.classList.add('hidden');
                    DOM.diagResultSection.style.display = 'none';
                }
                if (DOM.diagForm) DOM.diagForm.reset();
                updateStatsUI();

                alert('회원 탈퇴가 완료되었습니다.');
            }
        });
    }

    if (DOM.closeSignupModalBtn) {
        DOM.closeSignupModalBtn.addEventListener('click', () => {
            if (DOM.signupModal) DOM.signupModal.classList.add('hidden');
        });
    }

    if (DOM.signupModal) {
        DOM.signupModal.addEventListener('click', (e) => {
            if (e.target === DOM.signupModal) {
                DOM.signupModal.classList.add('hidden');
            }
        });
    }

    if (DOM.signupForm) {
        DOM.signupForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const pwd = document.getElementById('signup-pwd').value;
            const pwdConfirm = document.getElementById('signup-pwd-confirm').value;

            if (pwd !== pwdConfirm) {
                alert('비밀번호가 일치하지 않습니다.');
                return;
            }

            const user = {
                name: document.getElementById('signup-name').value,
                age: document.getElementById('signup-age').value,
                phone: document.getElementById('signup-phone').value,
                email: document.getElementById('signup-email').value,
                registeredAt: new Date().toISOString()
            };

            localStorage.setItem('k_wave_care_user', JSON.stringify(user));
            
            alert('회원가입이 완료되었습니다. K-WaveCare에 오신 것을 환영합니다!');
            DOM.signupModal.classList.add('hidden');
            DOM.signupForm.reset();
            
            checkUserLoginStatus();
        });
    }

    // 14. INITIAL EXECUTION ON LOAD
    checkUserLoginStatus();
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








