function createFocusTimer({ onChange = () => {}, onPhaseEnd = () => {} } = {}) {
  let workMinutes = 25;
  let breakMinutes = 5;
  let phase = 'work';
  let remainingSeconds = workMinutes * 60;
  let deadline = 0;
  let running = false;
  let sessionStarted = false;
  let completed = 0;
  let intention = '';
  let interval = null;
  let phaseTransitionTimeout = null;
  let justFinishedPhase = null;

  function snapshot() {
    let remaining = remainingSeconds;
    if (running && deadline) remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    return {
      workMinutes,
      breakMinutes,
      phase,
      remainingSeconds: remaining,
      totalSeconds: (phase === 'work' ? workMinutes : breakMinutes) * 60,
      running,
      sessionStarted,
      completed,
      intention,
      justFinishedPhase
    };
  }

  function emit() {
    onChange(snapshot());
  }

  function stopClock() {
    if (interval) clearInterval(interval);
    interval = null;
  }

  function advancePhase() {
    const finishedPhase = phase;
    running = false;
    deadline = 0;
    remainingSeconds = 0;
    justFinishedPhase = finishedPhase;
    if (finishedPhase === 'work') completed += 1;
    stopClock();
    emit();
    onPhaseEnd(finishedPhase, snapshot());
    if (phaseTransitionTimeout) clearTimeout(phaseTransitionTimeout);
    phaseTransitionTimeout = setTimeout(() => {
      if (justFinishedPhase !== finishedPhase) return;
      justFinishedPhase = null;
      phase = finishedPhase === 'work' ? 'break' : 'work';
      remainingSeconds = (phase === 'work' ? workMinutes : breakMinutes) * 60;
      phaseTransitionTimeout = null;
      if (finishedPhase === 'work') {
        running = true;
        deadline = Date.now() + remainingSeconds * 1000;
        interval = setInterval(tick, 1000);
      }
      emit();
    }, 1200);
  }

  function tick() {
    if (!running) return;
    remainingSeconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    if (remainingSeconds <= 0) {
      advancePhase();
      return;
    }
    emit();
  }

  function start(minutes = workMinutes, nextIntention = '') {
    const parsedMinutes = Number(minutes);
    if (!Number.isInteger(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 180) {
      throw new Error('La duración del enfoque debe ser de entre 1 y 180 minutos.');
    }
    workMinutes = parsedMinutes;
    breakMinutes = workMinutes >= 50 ? 10 : 5;
    phase = 'work';
    remainingSeconds = workMinutes * 60;
    intention = String(nextIntention || '').trim().slice(0, 80);
    justFinishedPhase = null;
    if (phaseTransitionTimeout) clearTimeout(phaseTransitionTimeout);
    phaseTransitionTimeout = null;
    sessionStarted = true;
    running = true;
    deadline = Date.now() + remainingSeconds * 1000;
    stopClock();
    interval = setInterval(tick, 1000);
    emit();
    return snapshot();
  }

  function toggle(minutes = workMinutes, nextBreakMinutes = breakMinutes, nextIntention = intention) {
    if (running) {
      remainingSeconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      running = false;
      deadline = 0;
      stopClock();
      emit();
      return snapshot();
    }

    if (justFinishedPhase) {
      const finishedPhase = justFinishedPhase;
      justFinishedPhase = null;
      if (phaseTransitionTimeout) clearTimeout(phaseTransitionTimeout);
      phaseTransitionTimeout = null;
      phase = finishedPhase === 'work' ? 'break' : 'work';
      remainingSeconds = (phase === 'work' ? workMinutes : breakMinutes) * 60;
    }

    if (!sessionStarted) {
      workMinutes = Number(minutes) || 25;
      breakMinutes = Number(nextBreakMinutes) || (workMinutes >= 50 ? 10 : 5);
      intention = String(nextIntention || '').trim().slice(0, 80);
      phase = 'work';
      remainingSeconds = workMinutes * 60;
      sessionStarted = true;
    }
    deadline = Date.now() + remainingSeconds * 1000;
    running = true;
    interval = setInterval(tick, 1000);
    emit();
    return snapshot();
  }

  function reset() {
    running = false;
    sessionStarted = false;
    deadline = 0;
    phase = 'work';
    justFinishedPhase = null;
    if (phaseTransitionTimeout) clearTimeout(phaseTransitionTimeout);
    phaseTransitionTimeout = null;
    remainingSeconds = workMinutes * 60;
    intention = '';
    stopClock();
    emit();
    return snapshot();
  }

  function pause() {
    if (!running) return snapshot();
    remainingSeconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    running = false;
    deadline = 0;
    stopClock();
    emit();
    return snapshot();
  }

  function getState() {
    if (running && deadline - Date.now() <= 0) advancePhase();
    return snapshot();
  }

  function dispose() {
    stopClock();
    if (phaseTransitionTimeout) clearTimeout(phaseTransitionTimeout);
    phaseTransitionTimeout = null;
    running = false;
    deadline = 0;
  }

  return { start, toggle, reset, pause, getState, dispose };
}

module.exports = { createFocusTimer };
