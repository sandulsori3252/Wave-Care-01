        },
        {
            category: 'Care',
            categoryName: 'Daily Care (주간 피로 및 스트레스 유형)',
            questions: [
                { id: 'q_care_1', text: '낮 동안 이유 없이 무기력하거나 피로감을 느낀다.' },
                { id: 'q_care_2', text: '스트레스를 받으면 몸이 굳거나 두통, 소화불량이 나타난다.' },
                { id: 'q_care_3', text: '휴식을 취해도 피로가 풀리지 않는 느낌이 든다.' }
            ]
        }
    ];

    function renderDiagnosisQuestions() {
        if (!DOM.diagForm) return;
        DOM.diagForm.innerHTML = '';
        
        diagnosisQuestions.forEach(cat => {
            const catDiv = document.createElement('div');
            catDiv.style.marginBottom = '2rem';
            catDiv.innerHTML = `<h4 style="color: #6c5ce7; margin-bottom: 1rem; border-bottom: 1px solid rgba(108, 92, 231, 0.2); padding-bottom: 0.5rem;">${cat.categoryName}</h4>`;
            
            cat.questions.forEach(q => {
                const qDiv = document.createElement('div');
                qDiv.className = 'form-group';
                qDiv.style.marginBottom = '1.5rem';
                qDiv.style.padding = '1rem';
                qDiv.style.background = 'rgba(255,255,255,0.02)';
                qDiv.style.borderRadius = '8px';
                
                qDiv.innerHTML = `
                    <label style="display: block; margin-bottom: 1rem; font-weight: 500; color: #e2e4f0;">${q.text}</label>
                    <div style="display: flex; gap: 1rem; justify-content: space-between;">
                        <label style="cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 0.5rem; flex: 1;">
                            <input type="radio" name="${q.id}" value="0" required />
                            <span style="font-size: 0.8rem; color: #8f94b5;">전혀 아니다</span>
                        </label>
                        <label style="cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 0.5rem; flex: 1;">
                            <input type="radio" name="${q.id}" value="1" />
                            <span style="font-size: 0.8rem; color: #8f94b5;">가끔 그렇다</span>
                        </label>
                        <label style="cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 0.5rem; flex: 1;">
                            <input type="radio" name="${q.id}" value="2" />
                            <span style="font-size: 0.8rem; color: #8f94b5;">자주 그렇다</span>
                        </label>
                        <label style="cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 0.5rem; flex: 1;">
                            <input type="radio" name="${q.id}" value="3" />
                            <span style="font-size: 0.8rem; color: #8f94b5;">항상 그렇다</span>
                        </label>
                    </div>
                `;
                catDiv.appendChild(qDiv);
            });
            DOM.diagForm.appendChild(catDiv);
        });
    }

    if (DOM.diagForm) {
        DOM.diagForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const formData = new FormData(DOM.diagForm);
            
            let scores = { Calm: 0, Deep: 0, Care: 0 };
            
            diagnosisQuestions.forEach(cat => {
                cat.questions.forEach(q => {
                    const val = formData.get(q.id);
                    if (val) scores[cat.category] += parseInt(val, 10);
                });
            });

            // Find highest score
            let maxType = 'Calm';
            let maxScore = scores.Calm;
            if (scores.Deep > maxScore) { maxType = 'Deep'; maxScore = scores.Deep; }
            if (scores.Care > maxScore) { maxType = 'Care'; maxScore = scores.Care; }

            state.diagnosedType = maxType;
            saveState();
            
            alert(`진단 완료!\n회원님의 수면/스트레스 유형은 '${maxType}' 입니다.\n관련된 챌린지와 명상 콘텐츠가 추천됩니다.`);
            
            displayDiagnosisResult();
            renderChallengeTimeline();
        });
    }

    if (DOM.resetDiagBtn) {
        DOM.resetDiagBtn.addEventListener('click', () => {
            if (confirm('진단 결과를 초기화하고 다시 검사하시겠습니까? (챌린지 진행도 초기화됨)')) {
                state.diagnosedType = null;
                state.challengeProgress = {};
                saveState();
                
                if (DOM.diagSection) DOM.diagSection.style.display = 'block';
                if (DOM.diagResultSection) DOM.diagResultSection.style.display = 'none';
                
                DOM.diagForm.reset();
                renderChallengeTimeline();
            }
        });
    }

    function displayDiagnosisResult() {
        if (!state.diagnosedType) return;
        
        if (DOM.diagSection) DOM.diagSection.style.display = 'none';
        if (DOM.diagResultSection) DOM.diagResultSection.style.display = 'block';
        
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
        if (!DOM.challengeTimeline) return;
        DOM.challengeTimeline.innerHTML = '';
        
        const type = state.diagnosedType;
        if (!type || !challenges[type]) {
            DOM.challengeTimeline.innerHTML = '<div style="color:#8f94b5; padding: 2rem; text-align:center;">맞춤 챌린지를 보려면 상단의 수면/스트레스 자가진단을 완료해 주세요.</div>';
            DOM.challengeProgress.style.width = '0%';
            DOM.challengeText.textContent = '0%';
            return;
        }

        const data = challenges[type];
