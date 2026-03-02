/* ============================================================
   script.js — Birthday Gift Picker

   MECHANIC:
   Two cards are shown. Tap one to KEEP it — it stays.
   The other card transforms into the next challenger.
   This repeats until the Insta360 Camera appears.
   The user must tap the camera to reveal their real gift.

   HOW TO EDIT:
   • INITIAL_PAIR  — the two opening gifts
   • CHALLENGERS   — the chain of challengers (camera must be LAST)
   • Set img: 'filename.jpg' and drop the file next to index.html.
     If the file is missing the emoji icon is used as fallback.
   ============================================================ */

// ─────────────────────────────────────────
// GIFT DATA
// ─────────────────────────────────────────

const INITIAL_PAIR = [
  { id: 'eggs',    label: '30 Eggs',                  icon: '🥚', img: 'eggs.png'    },
  { id: 'whiskey', label: 'Whiskey\nMonkey Shoulders', icon: '🥃', img: 'whiskey.png' }
];

// Each tap replaces the losing card with the next challenger below.
// The LAST entry is always the camera — the real gift.
const CHALLENGERS = [
  { id: 'ski',     label: 'Ski',                  icon: '⛷️', img: 'ski.png'    },
  { id: 'paddle',  label: 'Paddleboarding',        icon: '🏄', img: 'paddle.png' },
  { id: 'spa',     label: 'Spa Day',               icon: '🧖', img: 'spa.png'    },
  { id: 'massage', label: 'Massage',               icon: '💆', img: 'massage.png' },
  { id: 'wood',    label: 'Wood Cutting',          icon: '🪓', img: 'wood.avif'  },
  { id: 'camera',  label: 'Insta360 X5\nCamera',  icon: '📸', img: 'camera.png' }  // ← always last
];

// Total rounds = opening pick (1) + one per challenger
const TOTAL_ROUNDS = 1 + CHALLENGERS.length;   // 7

// ─────────────────────────────────────────
// STATE
// ─────────────────────────────────────────
let state = {
  challengerIdx: 0,        // next challenger to introduce
  leftGift:      null,
  rightGift:     null,
  phase:         'picking', // 'picking' | 'await-camera'
  animating:     false
};

// ─────────────────────────────────────────
// DOM REFS
// ─────────────────────────────────────────
const $screens = {
  start:  document.getElementById('screen-start'),
  game:   document.getElementById('screen-game'),
  result: document.getElementById('screen-result')
};

const $progressBar    = document.getElementById('progress-bar');
const $progressText   = document.getElementById('progress-text');
const $hintText       = document.getElementById('hint-text');
const $cardsArea      = document.getElementById('cards-area');
const $cardLeft       = document.getElementById('card-left');
const $cardRight      = document.getElementById('card-right');
const $btnContinue    = document.getElementById('btn-continue');
const $step5Msg       = document.getElementById('step5-msg');
const $resultTrophy   = document.getElementById('result-trophy');
const $resultTitle    = document.getElementById('result-title');
const $resultMsg      = document.getElementById('result-msg');
const $btnStart       = document.getElementById('btn-start');
const $btnReplay      = document.getElementById('btn-replay');
const $confettiCanvas = document.getElementById('confetti-canvas');

// ─────────────────────────────────────────
// SCREEN
// ─────────────────────────────────────────
function showScreen(name) {
  Object.entries($screens).forEach(([key, el]) =>
    el.classList.toggle('active', key === name)
  );
}

// ─────────────────────────────────────────
// INIT
// ─────────────────────────────────────────
function init() {
  $btnStart.addEventListener('click', startGame);
  $btnReplay.addEventListener('click', startGame);

  $cardLeft.addEventListener('click',  () => handleCardClick('left'));
  $cardRight.addEventListener('click', () => handleCardClick('right'));

  [$cardLeft, $cardRight].forEach(card => {
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); }
    });
  });

  window.addEventListener('resize', () => { if (confettiActive) resizeCanvas(); });

  showScreen('start');
}

// ─────────────────────────────────────────
// START / RESET
// ─────────────────────────────────────────
function startGame() {
  stopConfetti();

  state = {
    challengerIdx: 0,
    leftGift:      null,
    rightGift:     null,
    phase:         'picking',
    animating:     false
  };

  // Clean slate on cards
  [$cardLeft, $cardRight].forEach(c => { c.className = 'gift-card'; c.style.cssText = ''; });
  $btnContinue.classList.add('hidden');
  $step5Msg.innerHTML       = '';
  $hintText.style.opacity   = '1';
  $hintText.textContent     = 'Tap a gift to keep it.';

  setCardContent('left',  INITIAL_PAIR[0]);
  setCardContent('right', INITIAL_PAIR[1]);
  updateProgress();
  triggerEnterAnim();
  showScreen('game');
}

// ─────────────────────────────────────────
// PROGRESS BAR
// ─────────────────────────────────────────
function updateProgress() {
  const round = state.challengerIdx + 1;                    // 1-based
  $progressBar.style.width  = (round / TOTAL_ROUNDS * 100) + '%';
  $progressText.textContent = round + ' / ' + TOTAL_ROUNDS;
}

// ─────────────────────────────────────────
// SET CARD CONTENT
// ─────────────────────────────────────────
function setCardContent(side, gift) {
  const $media = document.getElementById('media-' + side);
  const $label = document.getElementById('label-' + side);
  const $card  = document.getElementById('card-'  + side);

  if (gift.img) {
    $media.innerHTML =
      `<img src="${gift.img}" alt="${gift.label}" onerror="this.outerHTML='${gift.icon}'" />`;
  } else {
    $media.textContent = gift.icon;
  }

  $label.textContent = gift.label;
  $card.setAttribute('aria-label', gift.label);

  if (side === 'left')  state.leftGift  = gift;
  if (side === 'right') state.rightGift = gift;
}

// ─────────────────────────────────────────
// HANDLE CARD TAP
// ─────────────────────────────────────────
function handleCardClick(side) {
  if (state.animating) return;

  const clicked   = side === 'left' ? state.leftGift : state.rightGift;
  const otherSide = side === 'left' ? 'right' : 'left';

  // ── Waiting for user to tap the camera after a wrong pick ──
  if (state.phase === 'await-camera') {
    if (clicked.id === 'camera') {
      const $cam = document.getElementById('card-' + side);
      $cam.classList.remove('highlighted');
      $cam.classList.add('selected');
      setTimeout(revealResult, 500);
    }
    return;
  }

  // ── Camera is on screen → final round ──
  const cameraIsLeft  = state.leftGift  && state.leftGift.id  === 'camera';
  const cameraIsRight = state.rightGift && state.rightGift.id === 'camera';

  if (cameraIsLeft || cameraIsRight) {
    const cameraSide = cameraIsLeft ? 'left' : 'right';

    if (clicked.id === 'camera') {
      // ✓ Correct pick — straight to reveal
      document.getElementById('card-' + side).classList.add('selected', 'no-interact');
      document.getElementById('card-' + otherSide).classList.add('no-interact');
      setTimeout(revealResult, 500);
    } else {
      // ✗ Wrong pick — tease, then highlight camera
      document.getElementById('card-' + side).classList.add('rejected');
      setTimeout(() => {
        const $cam = document.getElementById('card-' + cameraSide);
        $cam.className  = 'gift-card highlighted';
        $cam.style.cssText = '';
        $step5Msg.innerHTML =
          'Not quite 😄 Your real gift is the other one.<br>'
          + '<span class="cta">Tap the camera to reveal. 👆</span>';
        $hintText.style.opacity = '0';
        state.phase = 'await-camera';
      }, 380);
    }
    return;
  }

  // ── Normal round — keep winner, replace loser ──
  if (state.challengerIdx >= CHALLENGERS.length) return;

  state.animating = true;
  const nextChallenger = CHALLENGERS[state.challengerIdx++];
  updateProgress();

  // Brief "kept" flash on the winner
  const $winner = document.getElementById('card-' + side);
  $winner.classList.add('picked');
  setTimeout(() => $winner.classList.remove('picked'), 480);

  // Swap the loser card → new challenger
  swapCard(otherSide, nextChallenger, () => {
    state.animating = false;

    // Camera just appeared — disable the other card entirely
    if (nextChallenger.id === 'camera') {
      const $other = document.getElementById('card-' + side);
      $other.classList.add('rejected');
      $other.setAttribute('tabindex', '-1');
      $other.setAttribute('aria-disabled', 'true');
      $hintText.style.opacity = '0';
      $step5Msg.textContent   = 'Nice try… maybe you should try the other gift 😏';
    }
  });
}

// ─────────────────────────────────────────
// CARD SWAP ANIMATION
// Phase 1 — slide/fade out  (260 ms)
// Content update
// Phase 2 — slide/fade in   (340 ms)
// ─────────────────────────────────────────
function swapCard(side, newGift, callback) {
  const $card = document.getElementById('card-' + side);

  // Exit
  $card.style.transition    = 'opacity 260ms ease, transform 260ms ease';
  $card.style.opacity       = '0';
  $card.style.transform     = 'translateY(24px) scale(0.88)';
  $card.style.pointerEvents = 'none';

  setTimeout(() => {
    setCardContent(side, newGift);

    // Snap to enter position without transition
    $card.style.transition = 'none';
    $card.style.transform  = 'translateY(-20px) scale(0.9)';
    $card.style.opacity    = '0';
    void $card.offsetWidth; // force browser reflow

    // Enter
    $card.style.transition =
      'opacity 320ms ease, transform 340ms cubic-bezier(0.34,1.56,0.64,1)';
    $card.style.opacity   = '1';
    $card.style.transform = 'translateY(0) scale(1)';

    setTimeout(() => {
      $card.style.transition    = '';
      $card.style.transform     = '';
      $card.style.opacity       = '';
      $card.style.pointerEvents = '';
      if (callback) callback();
    }, 360);
  }, 270);
}

// ─────────────────────────────────────────
// CARDS ENTER ANIMATION (on start)
// ─────────────────────────────────────────
function triggerEnterAnim() {
  $cardsArea.classList.remove('step-enter');
  void $cardsArea.offsetWidth;
  $cardsArea.classList.add('step-enter');
  setTimeout(() => $cardsArea.classList.remove('step-enter'), 700);
}

// ─────────────────────────────────────────
// REVEAL RESULT
// ─────────────────────────────────────────
function revealResult() {
  $progressBar.style.width  = '100%';
  $resultTrophy.textContent = '🎉';
  $resultTitle.textContent  = 'Congratulations!';
  $resultMsg.innerHTML =
    'You unlocked your real gift:<br>'
    + '<strong>Insta360 X5 Camera</strong>.<br><br>'
    + 'Happy 30th Birthday ❤️';
  showScreen('result');
  launchConfetti();
}

// ─────────────────────────────────────────
// CONFETTI
// ─────────────────────────────────────────
let confettiActive = false;
let confettiRAF    = null;

const CONFETTI_COLORS = [
  '#ffd700','#ff6b6b','#6bcb77','#4d96ff',
  '#ff922b','#da77f2','#74c0fc','#ffffff'
];

function resizeCanvas() {
  $confettiCanvas.width  = window.innerWidth;
  $confettiCanvas.height = window.innerHeight;
}

function launchConfetti() {
  resizeCanvas();
  const ctx = $confettiCanvas.getContext('2d');
  const particles = [];

  for (let i = 0; i < 200; i++) {
    particles.push({
      x:     Math.random() * $confettiCanvas.width,
      y:     -30 - Math.random() * 250,
      vx:    (Math.random() - 0.5) * 5,
      vy:    Math.random() * 3 + 1.8,
      rot:   Math.random() * 360,
      rv:    (Math.random() - 0.5) * 9,
      w:     Math.random() * 10 + 5,
      h:     Math.random() * 5  + 3,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      alpha: 1
    });
  }

  confettiActive = true;

  function frame() {
    ctx.clearRect(0, 0, $confettiCanvas.width, $confettiCanvas.height);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.055; p.rot += p.rv;
      if (p.y > $confettiCanvas.height * 0.75) {
        p.alpha -= 0.018;
        if (p.alpha <= 0) { particles.splice(i, 1); continue; }
      }
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot * Math.PI / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (particles.length > 0 && confettiActive) {
      confettiRAF = requestAnimationFrame(frame);
    } else {
      stopConfetti();
    }
  }

  stopConfetti();
  confettiRAF = requestAnimationFrame(frame);
  setTimeout(stopConfetti, 7000);
}

function stopConfetti() {
  confettiActive = false;
  if (confettiRAF) { cancelAnimationFrame(confettiRAF); confettiRAF = null; }
  const ctx = $confettiCanvas.getContext('2d');
  ctx.clearRect(0, 0, $confettiCanvas.width, $confettiCanvas.height);
}

// ─────────────────────────────────────────
// BOOT
// ─────────────────────────────────────────
init();
