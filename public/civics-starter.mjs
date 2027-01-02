const card = document.querySelector('[data-starter-card]');
if (card) {
  const es = document.documentElement.lang === 'es';
  const choices = card.querySelector('.starter-choices');
  const feedback = card.querySelector('[role="status"]');
  const next = card.querySelector('.starter-next');
  const continueLink = next.querySelector('a');
  const startLink = document.querySelector('a[href="#first-question"]');
  const sampleKey = 'immigra.civics.sample.v1';

  // Use the same one-hour handoff as loadStarter. Returning to the guide
  // must not change the answer, extend its lifetime or count a second answer.
  function hasRecentSample() {
    try {
      const sample = JSON.parse(localStorage.getItem(sampleKey));
      if (typeof sample?.review !== 'boolean' || !Number.isFinite(sample.time)) return false;
      const age = Date.now() - sample.time;
      return age >= 0 && age < 3600000;
    } catch {
      return false;
    }
  }

  function continuePractice() {
    if (!startLink) return;
    startLink.removeEventListener('click', focusQuestion);
    startLink.href = continueLink.href;
    startLink.textContent = continueLink.textContent;
  }

  function focusQuestion(event) {
    event.preventDefault();
    card.scrollIntoView({block: 'center'});
    choices.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }

  choices.hidden = false;
  if (hasRecentSample()) continuePractice();
  else startLink?.addEventListener('click', focusQuestion);

  choices.addEventListener('click', event => {
    const button = event.target.closest('button[data-choice]');
    if (!button || !next.hidden) return;
    const index = Number(card.dataset.correct);
    const correctButton = choices.querySelector('[data-choice="' + index + '"]');
    const correct = button === correctButton;
    correctButton.dataset.result = 'correct';
    if (!correct) button.dataset.result = 'review';
    for (const option of choices.children) option.disabled = true;
    const lead = correct ? (es ? '¡Correcto!' : 'Correct!') : (es ? 'Para repasar.' : 'Worth reviewing.');
    const answer = document.createElement('span');
    answer.lang = 'en';
    answer.textContent = card.dataset.answer;
    if (es) {
      feedback.append(`${lead} La respuesta es «${correctButton.textContent}». En inglés, «`, answer, '».');
    } else {
      feedback.append(`${lead} The answer is “`, answer, '”.');
    }
    try { localStorage.setItem(sampleKey, JSON.stringify({review: !correct, time: Date.now()})); } catch {}
    next.hidden = false;
    continuePractice();
    continueLink.focus();
    document.dispatchEvent(new Event('immigra:sample-completed'));
  });
}
