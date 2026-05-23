    function renderChallengeTimeline() {
        if (!DOM.challengeTimeline) return;
        DOM.challengeTimeline.innerHTML = '';
        
        const type = state.diagnosedType;
        if (!type || !challenges[type]) {
            DOM.challengeTimeline.innerHTML = '<div style="color:#8f94b5; padding: 2rem; text-align:center;">맞춤 챌린지를 보려면 상단의 수면/스트레스 자가진단을 완료해 주세요.</div>';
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
            DOM.challengeTimeline.appendChild(dayCard);
            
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
