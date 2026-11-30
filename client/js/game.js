/**
 * Game Manager - Handles Real-Time Game UI, Poker Table Rendering, Audio & Quick Bets
 */
const GameManager = (() => {
  let socket = null;
  let latestState = null;
  let previousCommunityCount = 0;
  let isTournamentOver = false;

  function init(s) {
    socket = s;

    // Socket game events
    socket.on('game:started', onGameStarted);
    socket.on('game:state', onGameState);
    socket.on('game:actionTaken', onActionTaken);
    socket.on('game:roundEnded', onRoundEnded);
    socket.on('game:nextRoundWaiting', onNextRoundWaiting);
    socket.on('game:tournamentEnded', onTournamentEnded);
    socket.on('game:error', onGameError);

    // Primary action button listeners
    document.getElementById('btn-fold').addEventListener('click', () => sendAction('fold'));
    document.getElementById('btn-check').addEventListener('click', () => sendAction('check'));
    document.getElementById('btn-call').addEventListener('click', () => sendAction('call'));
    document.getElementById('btn-raise').addEventListener('click', toggleRaiseControls);
    document.getElementById('btn-raise-confirm').addEventListener('click', confirmRaise);
    document.getElementById('btn-next-round').addEventListener('click', requestNextRound);

    // Leave Table button & confirmation modal
    const btnLeaveTable = document.getElementById('btn-leave-table');
    const btnResultLeaveTable = document.getElementById('btn-result-leave-table');
    const modalConfirmLeave = document.getElementById('modal-confirm-leave');
    const btnLeaveCancel = document.getElementById('btn-leave-cancel');
    const btnLeaveConfirm = document.getElementById('btn-leave-confirm');

    if (btnLeaveTable) {
      btnLeaveTable.addEventListener('click', () => {
        modalConfirmLeave.style.display = 'flex';
      });
    }

    if (btnResultLeaveTable) {
      btnResultLeaveTable.addEventListener('click', () => {
        modalConfirmLeave.style.display = 'flex';
      });
    }

    if (btnLeaveCancel) {
      btnLeaveCancel.addEventListener('click', () => {
        modalConfirmLeave.style.display = 'none';
      });
    }

    if (btnLeaveConfirm) {
      btnLeaveConfirm.addEventListener('click', () => {
        modalConfirmLeave.style.display = 'none';
        isTournamentOver = false;
        latestState = null;
        previousCommunityCount = 0;
        document.getElementById('btn-next-round').textContent = 'Next Round →';
        LobbyManager.leaveRoom();
        showToast('You left the table', 'info');
      });
    }

    // Raise slider & input synchronization
    const slider = document.getElementById('raise-slider');
    const input = document.getElementById('raise-input');

    slider.addEventListener('input', (e) => {
      input.value = e.target.value;
    });

    input.addEventListener('input', (e) => {
      slider.value = e.target.value;
    });

    // Quick bet multiplier buttons
    const quickButtons = document.querySelectorAll('.btn-quick');
    quickButtons.forEach(btn => {
      btn.addEventListener('click', () => handleQuickBet(btn.dataset.multiplier));
    });
  }

  // --- Socket Event Handlers ---

  function onGameStarted(data) {
    console.log('[Game] Game started in room:', data.roomId);
    switchToGameScreen();
    previousCommunityCount = 0;
    SoundManager.playCardDeal();
    showToast('The hand has begun! Dealing cards...', 'success');

    const roomIdEl = document.getElementById('game-room-id');
    if (roomIdEl) roomIdEl.textContent = data.roomId;
  }

  function onGameState(state) {
    const isNextRoundStarted = latestState?.phase === 'round_ended' && state.phase !== 'round_ended';
    if (isNextRoundStarted) {
      document.getElementById('screen-result').style.display = 'none';
      const nextRoundButton = document.getElementById('btn-next-round');
      nextRoundButton.disabled = false;
      nextRoundButton.textContent = 'Next Round →';
    }

    latestState = state;

    // Sound effect on new community cards
    const currentCommCount = (state.communityCards || []).length;
    if (currentCommCount > previousCommunityCount) {
      SoundManager.playCardDeal();
      previousCommunityCount = currentCommCount;
    }

    renderGameState(state);
  }

  function onActionTaken(data) {
    const isSelf = data.playerId === SocketManager.getId();

    // Trigger corresponding audio effects
    if (data.action === 'check') {
      SoundManager.playCheckKnock();
    } else if (data.action === 'call' || data.action === 'raise') {
      SoundManager.playChipBet();
    } else if (data.action === 'fold') {
      SoundManager.playFold();
    }

    const actionText = data.amount > 0
      ? `${data.playerName} ${data.action}ed ${data.amount.toLocaleString()} chips`
      : `${data.playerName} ${data.action}ed`;

    showToast(actionText, data.action === 'fold' ? 'error' : 'info');
  }

  function onRoundEnded(data) {
    SoundManager.playWinChime();
    const nextRoundButton = document.getElementById('btn-next-round');
    nextRoundButton.disabled = false;
    nextRoundButton.textContent = 'Next Round →';

    const resultOverlay = document.getElementById('screen-result');
    const resultTitle = document.getElementById('result-title');
    const resultCards = document.getElementById('result-cards');
    const resultHand = document.getElementById('result-hand');
    const resultPot = document.getElementById('result-pot');
    const winnerHoleCards = document.getElementById('result-winner-hole-cards');
    const winnerHoleSection = document.getElementById('result-hole-section');

    const winners = data.handWinners;
    winnerHoleCards.innerHTML = '';
    winnerHoleSection.style.display = 'none';

    if (winners.isUncontested) {
      resultTitle.textContent = `${winners.uncontestedWinner.name} Wins!`;
      resultHand.textContent = 'All opponents folded';
      resultCards.innerHTML = '';
      const cards = winners.uncontestedWinner.cards || [];
      winnerHoleCards.innerHTML = cards.map(renderCard).join('');
      winnerHoleSection.style.display = cards.length > 0 ? 'flex' : 'none';
      const totalWon = winners.payouts[winners.uncontestedWinner.id] || 0;
      resultPot.textContent = `Pot won: ${totalWon.toLocaleString()} chips`;
    } else {
      // Showdown winners
      const allWinners = [];
      for (const potResult of winners.potResults) {
        for (const w of potResult.winners) {
          allWinners.push(w);
        }
      }

      const winnerNames = [...new Set(allWinners.map(w => w.name))].join(', ');
      resultTitle.textContent = `Winner: ${winnerNames}!`;

      const bestHandName = allWinners[0]?.handName || 'Best Hand';
      resultHand.textContent = bestHandName;
      const cards = allWinners[0]?.cards || [];
      winnerHoleCards.innerHTML = cards.map(renderCard).join('');
      winnerHoleSection.style.display = cards.length > 0 ? 'flex' : 'none';

      // Render showdown community cards
      resultCards.innerHTML = (data.communityCards || []).map(renderCard).join('');

      const totalPotWon = Object.values(winners.payouts).reduce((a, b) => a + b, 0);
      resultPot.textContent = `Total Pot: ${totalPotWon.toLocaleString()} chips`;
    }

    resultOverlay.style.display = 'flex';
  }

  function onNextRoundWaiting(data) {
    const nextRoundButton = document.getElementById('btn-next-round');
    const isReady = (data.readyPlayerIds || []).includes(SocketManager.getId());
    nextRoundButton.disabled = isReady;
    nextRoundButton.textContent = isReady ? 'Menunggu pemain...' : 'Next Round →';
  }

  function onTournamentEnded(data) {
    isTournamentOver = true;
    SoundManager.playWinChime();

    const resultOverlay = document.getElementById('screen-result');
    const nextRoundButton = document.getElementById('btn-next-round');
    nextRoundButton.disabled = false;
    document.getElementById('result-title').textContent = `🏆 TOURNAMENT CHAMPION 🏆`;
    document.getElementById('result-hand').textContent = `${data.winner.name} collected all the chips!`;
    document.getElementById('result-cards').innerHTML = '';
    document.getElementById('result-pot').textContent = `Final Balance: ${data.winner.chips.toLocaleString()} chips`;
    nextRoundButton.textContent = 'Return to Lobby';
    resultOverlay.style.display = 'flex';
  }

  function onGameError(data) {
    showToast(data.message, 'error');
  }

  // --- Rendering UI ---

  function switchToGameScreen() {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById('screen-game').classList.add('active');
    document.body.classList.add('game-screen-active');
  }

  function renderGameState(state) {
    switchToGameScreen();

    // 1. Render Community Cards
    const communityContainer = document.getElementById('community-cards');
    if (communityContainer) {
      const cards = state.communityCards || [];
      let html = '';
      for (let i = 0; i < 5; i++) {
        if (i < cards.length) {
          html += renderCard(cards[i]);
        } else {
          // Empty slot placeholder
          html += '<div class="card" style="opacity: 0.12; border: 2px dashed rgba(255,255,255,0.4); background: transparent;"></div>';
        }
      }
      communityContainer.innerHTML = html;
    }

    // 2. Render Pot
    const potDisplay = document.getElementById('pot-display');
    if (potDisplay) {
      const potAmount = potDisplay.querySelector('.pot-amount');
      if (potAmount) {
        potAmount.textContent = `${(state.totalPot || 0).toLocaleString()} chips`;
      }
    }

    // 3. Render Seats with Positions & Blinds
    const seatsContainer = document.getElementById('player-seats');
    const myId = SocketManager.getId();

    if (seatsContainer) {
      // Determine Small Blind and Big Blind positions
      const activePlayers = state.players.filter(p => p.chips > 0 || p.currentBet > 0);
      let sbIndex = -1;
      let bbIndex = -1;

      if (activePlayers.length === 2) {
        sbIndex = state.dealerIndex;
        bbIndex = (state.dealerIndex + 1) % state.players.length;
      } else if (activePlayers.length > 2) {
        sbIndex = (state.dealerIndex + 1) % state.players.length;
        bbIndex = (state.dealerIndex + 2) % state.players.length;
      }

      const selfPlayer = state.players.find(p => p.id === myId);
      const selfSeatIndex = selfPlayer ? selfPlayer.seatIndex : 0;

      seatsContainer.innerHTML = state.players.map((p, idx) => {
        const isCurrentTurn = p.id === state.currentTurnPlayerId;
        const isSelf = p.id === myId;
        const isSB = idx === sbIndex && state.phase === 'preflop';
        const isBB = idx === bbIndex && state.phase === 'preflop';
        // Relative seat: player is always placed at bottom center (seat 0)
        const visualSeat = (p.seatIndex - selfSeatIndex + 6) % 6;
        return renderSeat(p, isCurrentTurn, isSelf, isSB, isBB, visualSeat);
      }).join('');
    }

    // 4. Update Action Panel
    updateActionPanel(state);
  }

  function updateActionPanel(state) {
    const actionPanel = document.getElementById('action-panel');
    const myId = SocketManager.getId();
    const selfPlayer = state.players.find(p => p.id === myId);

    if (!selfPlayer || selfPlayer.folded || state.phase === 'showdown' || state.phase === 'round_ended') {
      actionPanel.style.display = 'none';
      return;
    }

    actionPanel.style.display = 'block';

    const isMyTurn = state.currentTurnPlayerId === myId;
    const btnFold = document.getElementById('btn-fold');
    const btnCheck = document.getElementById('btn-check');
    const btnCall = document.getElementById('btn-call');
    const btnRaise = document.getElementById('btn-raise');
    const callAmountSpan = document.getElementById('call-amount');

    const toCall = (state.currentBet || 0) - (selfPlayer.currentBet || 0);

    // Enable/disable based on turn
    btnFold.disabled = !isMyTurn;
    btnCheck.disabled = !isMyTurn || toCall > 0;
    btnCall.disabled = !isMyTurn || toCall <= 0;
    btnRaise.disabled = !isMyTurn || selfPlayer.chips <= toCall;

    if (toCall > 0) {
      btnCheck.style.display = 'none';
      btnCall.style.display = 'inline-flex';
      const actualCall = Math.min(selfPlayer.chips, toCall);
      callAmountSpan.textContent = `(${actualCall.toLocaleString()})`;
    } else {
      btnCheck.style.display = 'inline-flex';
      btnCall.style.display = 'none';
    }

    // Configure Raise Slider Limits
    const minTotal = (state.currentBet || 0) + (state.minRaise || 100);
    const maxTotal = selfPlayer.currentBet + selfPlayer.chips;

    const slider = document.getElementById('raise-slider');
    const input = document.getElementById('raise-input');

    if (slider && input) {
      slider.min = minTotal;
      slider.max = maxTotal;
      slider.step = state.minRaise || 50;

      input.min = minTotal;
      input.max = maxTotal;
      input.step = state.minRaise || 50;

      if (Number(input.value) < minTotal || Number(input.value) > maxTotal) {
        input.value = minTotal;
        slider.value = minTotal;
      }
    }
  }

  function handleQuickBet(multiplier) {
    if (!latestState) return;
    const myId = SocketManager.getId();
    const selfPlayer = latestState.players.find(p => p.id === myId);
    if (!selfPlayer) return;

    const slider = document.getElementById('raise-slider');
    const input = document.getElementById('raise-input');
    const minTotal = Number(slider.min);
    const maxTotal = Number(slider.max);
    const currentBet = latestState.currentBet || 100;
    const pot = latestState.totalPot || 0;

    let target = minTotal;

    switch (multiplier) {
      case 'min':
        target = minTotal;
        break;
      case '2x':
        target = Math.max(minTotal, currentBet * 2);
        break;
      case '3x':
        target = Math.max(minTotal, currentBet * 3);
        break;
      case 'half_pot':
        target = Math.max(minTotal, currentBet + Math.floor(pot / 2));
        break;
      case 'pot':
        target = Math.max(minTotal, currentBet + pot);
        break;
      case 'allin':
        target = maxTotal;
        break;
    }

    target = Math.min(maxTotal, Math.max(minTotal, target));
    slider.value = target;
    input.value = target;
  }

  function toggleRaiseControls() {
    const controls = document.getElementById('raise-controls');
    const quickBets = document.getElementById('quick-bets');
    const isShowing = controls.style.display === 'flex';

    if (!isShowing) {
      controls.style.display = 'flex';
      quickBets.style.display = 'flex';
    } else {
      controls.style.display = 'none';
      quickBets.style.display = 'none';
    }
  }

  function confirmRaise() {
    const input = document.getElementById('raise-input');
    const amount = Number(input.value);
    sendAction('raise', amount);
    document.getElementById('raise-controls').style.display = 'none';
    document.getElementById('quick-bets').style.display = 'none';
  }

  function sendAction(action, amount = 0) {
    if (!socket) return;
    socket.emit('game:action', { action, amount });
  }

  function requestNextRound() {
    if (!socket) return;
    if (isTournamentOver) {
      document.getElementById('screen-result').style.display = 'none';
      isTournamentOver = false;
      document.getElementById('btn-next-round').textContent = 'Next Round →';
      socket.emit('room:returnToLobby');
      LobbyManager.returnToLobby();
      return;
    }

    socket.emit('game:nextRound');
  }

  /**
 * Render a playing card element using vector assets from assets/cards/
 */
  function renderCard(card) {
    if (!card) {
      return `
        <div class="card card-back">
          <img src="assets/cards/card_back.svg" alt="Card Back" class="card-img" />
        </div>
      `;
    }

    const suit = card.suit ? card.suit.toLowerCase() : 'spades';
    const rank = card.rank || 'A';
    const isRed = suit === 'hearts' || suit === 'diamonds';
    const cardSrc = `assets/cards/${suit}_${rank}.svg`;

    return `
      <div class="card ${isRed ? 'card-red' : ''}">
        <img src="${cardSrc}" alt="${rank} of ${suit}" class="card-img" />
      </div>
    `;
  }

  /**
   * Render a player seat
   */
  function renderSeat(player, isCurrentTurn = false, isSelf = false, isSB = false, isBB = false, visualSeat = 0) {
    if (!player) {
      return `<div class="seat-avatar">?</div>`;
    }

    const initial = player.name.charAt(0).toUpperCase();
    const cards = player.cards || [];
    const chipDisplay = player.chips != null ? player.chips.toLocaleString() : '—';
    const showSelfProfileBesideCards = isSelf && cards.length > 1;
    const avatarMarkup = `
      <div class="seat-avatar-container ${showSelfProfileBesideCards ? 'seat-avatar-container-self' : ''}">
        <div class="seat-avatar-wrap">
          <div class="seat-avatar">${initial}</div>
          ${player.isDealer ? '<div class="seat-dealer" title="Dealer Button">D</div>' : ''}
          ${isSB ? '<div class="seat-blind">SB</div>' : ''}
          ${isBB ? '<div class="seat-blind">BB</div>' : ''}
        </div>
        ${showSelfProfileBesideCards ? `
          <div class="seat-profile-details">
            <div class="seat-name">${escapeHtml(player.name)}</div>
            <div class="seat-chips">🪙 ${chipDisplay}</div>
          </div>
        ` : ''}
      </div>
    `;
    const renderedCards = cards.map(renderCard).join('');

    return `
      <div class="seat ${isCurrentTurn ? 'active-turn' : ''} ${player.folded ? 'folded' : ''} ${isSelf ? 'seat-self' : ''}" data-seat="${visualSeat}">
        ${showSelfProfileBesideCards ? '' : avatarMarkup}
        ${showSelfProfileBesideCards ? '' : `<div class="seat-name">${escapeHtml(player.name)}</div>`}
        ${showSelfProfileBesideCards ? '' : `<div class="seat-chips">🪙 ${chipDisplay}</div>`}
        ${cards.length > 0 ? `
          <div class="seat-cards ${isSelf ? 'seat-cards-self' : ''}">
            ${renderedCards}
            ${showSelfProfileBesideCards ? avatarMarkup : ''}
          </div>
        ` : ''}
        ${player.currentBet > 0 ? `<div class="seat-bet">🪙 ${player.currentBet.toLocaleString()}</div>` : ''}
      </div>
    `;
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  return { init, renderCard, renderSeat };
})();
