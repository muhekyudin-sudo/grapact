/**
 * Voice Chat Manager - WebRTC mesh voice for players in the same room.
 */
const VoiceChatManager = (() => {
  const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];
  const peers = new Map();
  let socket = null;
  let inRoom = false;
  let micEnabled = false;
  let microphoneRequestPending = false;
  let microphoneRequestId = 0;
  let speakerEnabled = true;
  let localStream = null;
  let micButton = null;
  let speakerButton = null;
  let speakerIcon = null;
  let audioContainer = null;

  function init(s) {
    socket = s;
    micButton = document.getElementById('btn-toggle-mic');
    speakerButton = document.getElementById('btn-toggle-speaker');
    speakerIcon = document.getElementById('speaker-icon');
    audioContainer = document.getElementById('voice-audio-container');

    micButton.addEventListener('click', toggleMicrophone);
    speakerButton.addEventListener('click', toggleSpeaker);

    socket.on('room:created', joinRoom);
    socket.on('room:joined', joinRoom);
    socket.on('room:reconnected', joinRoom);
    socket.on('room:reconnectFailed', leaveRoom);
    socket.on('voice:peers', onPeers);
    socket.on('voice:peerJoined', onPeerJoined);
    socket.on('voice:peerLeft', onPeerLeft);
    socket.on('voice:signal', onSignal);
    socket.on('voice:error', onVoiceError);
    socket.on('disconnect', onDisconnect);

    updateControls();
  }

  function joinRoom() {
    if (inRoom) return;
    inRoom = true;
    updateControls();

    if (typeof RTCPeerConnection === 'undefined') {
      showToast('Voice chat is not supported by this browser.', 'error');
      return;
    }

    socket.emit('voice:join');
  }

  async function toggleMicrophone() {
    if (microphoneRequestPending) return;
    if (micEnabled) {
      disableMicrophone();
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Microphone access requires HTTPS or localhost.', 'error');
      return;
    }

    const requestId = ++microphoneRequestId;
    microphoneRequestPending = true;
    updateControls();

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        },
        video: false
      });

      if (requestId !== microphoneRequestId || !inRoom) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      const track = stream.getAudioTracks()[0];
      if (!track) {
        throw new Error('No microphone audio track was created.');
      }

      await Promise.all(
        [...peers.values()].map(peer => peer.audioSender.replaceTrack(track))
      );

      localStream = stream;
      micEnabled = true;
      track.addEventListener('ended', () => onMicrophoneTrackEnded(track), { once: true });
      updateControls();
      showToast('Microphone on', 'info');
    } catch (error) {
      if (stream) stream.getTracks().forEach(track => track.stop());
      if (requestId === microphoneRequestId) {
        console.error('[Voice] Unable to enable microphone:', error);
        showToast(`Could not enable microphone: ${error.message}`, 'error');
      }
    } finally {
      if (requestId === microphoneRequestId) {
        microphoneRequestPending = false;
        updateControls();
      }
    }
  }

  function disableMicrophone() {
    const stream = localStream;
    localStream = null;
    micEnabled = false;
    updateControls();

    for (const peer of peers.values()) {
      peer.audioSender.replaceTrack(null).catch(error => {
        console.error('[Voice] Unable to stop sending microphone audio:', error);
      });
    }

    if (stream) stream.getTracks().forEach(track => track.stop());
    showToast('Microphone off', 'info');
  }

  function onMicrophoneTrackEnded(track) {
    if (!localStream || !localStream.getAudioTracks().includes(track)) return;
    localStream = null;
    micEnabled = false;
    updateControls();
    for (const peer of peers.values()) {
      peer.audioSender.replaceTrack(null).catch(error => {
        console.error('[Voice] Unable to stop sending microphone audio:', error);
      });
    }
    showToast('Microphone disconnected', 'error');
  }

  function toggleSpeaker() {
    speakerEnabled = !speakerEnabled;
    for (const peer of peers.values()) {
      if (!peer.audio) continue;
      peer.audio.muted = !speakerEnabled;
      if (speakerEnabled) {
        peer.audio.play().catch(error => {
          console.warn('[Voice] Remote audio playback was blocked:', error);
        });
      }
    }
    updateControls();
    showToast(speakerEnabled ? 'Speaker on' : 'Speaker off', 'info');
  }

  function onPeers(data) {
    (data.peers || []).forEach(peer => ensurePeerConnection(peer.id));
  }

  function onPeerJoined(data) {
    if (data.peer) ensurePeerConnection(data.peer.id);
  }

  function onPeerLeft(data) {
    closePeer(data.peerId);
  }

  function ensurePeerConnection(peerId) {
    if (!peerId || peerId === socket.id || peers.has(peerId) || !inRoom) return;

    const connection = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const audioSender = connection.addTransceiver('audio', { direction: 'sendrecv' }).sender;
    const peer = {
      connection,
      audioSender,
      audio: null,
      polite: String(socket.id).localeCompare(String(peerId)) > 0,
      makingOffer: false,
      ignoreOffer: false,
      isSettingRemoteAnswerPending: false,
      pendingCandidates: []
    };
    peers.set(peerId, peer);

    connection.onicecandidate = event => {
      if (event.candidate && peers.get(peerId) === peer) {
        socket.emit('voice:signal', {
          to: peerId,
          candidate: event.candidate.toJSON()
        });
      }
    };

    connection.onnegotiationneeded = async () => {
      try {
        peer.makingOffer = true;
        await connection.setLocalDescription();
        socket.emit('voice:signal', {
          to: peerId,
          description: connection.localDescription
        });
      } catch (error) {
        console.error('[Voice] WebRTC negotiation failed:', error);
      } finally {
        peer.makingOffer = false;
      }
    };

    connection.ontrack = event => {
      if (!peer.audio) {
        peer.audio = document.createElement('audio');
        peer.audio.autoplay = true;
        peer.audio.playsInline = true;
        audioContainer.appendChild(peer.audio);
      }

      peer.audio.muted = !speakerEnabled;
      peer.audio.srcObject = event.streams[0] || new MediaStream([event.track]);
      peer.audio.play().catch(error => {
        console.warn('[Voice] Remote audio playback was blocked:', error);
      });
    };

    if (localStream) {
      audioSender.replaceTrack(localStream.getAudioTracks()[0]).catch(error => {
        console.error('[Voice] Unable to attach microphone to peer:', error);
      });
    }
  }

  async function onSignal(data) {
    if (!data || !data.from || !inRoom) return;
    ensurePeerConnection(data.from);
    const peer = peers.get(data.from);
    if (!peer) return;

    const { connection } = peer;
    try {
      if (data.description) {
        const readyForOffer = !peer.makingOffer &&
          (connection.signalingState === 'stable' || peer.isSettingRemoteAnswerPending);
        const offerCollision = data.description.type === 'offer' && !readyForOffer;
        peer.ignoreOffer = !peer.polite && offerCollision;
        if (peer.ignoreOffer) return;

        peer.isSettingRemoteAnswerPending = data.description.type === 'answer';
        await connection.setRemoteDescription(data.description);
        peer.isSettingRemoteAnswerPending = false;

        if (data.description.type === 'offer') {
          await connection.setLocalDescription();
          socket.emit('voice:signal', {
            to: data.from,
            description: connection.localDescription
          });
        }

        for (const candidate of peer.pendingCandidates.splice(0)) {
          await connection.addIceCandidate(candidate);
        }
      } else if (data.candidate && !peer.ignoreOffer) {
        if (connection.remoteDescription) {
          await connection.addIceCandidate(data.candidate);
        } else {
          peer.pendingCandidates.push(data.candidate);
        }
      }
    } catch (error) {
      peer.isSettingRemoteAnswerPending = false;
      if (!peer.ignoreOffer) {
        console.error('[Voice] Failed to process WebRTC signaling:', error);
      }
    }
  }

  function closePeer(peerId) {
    const peer = peers.get(peerId);
    if (!peer) return;
    peer.connection.close();
    if (peer.audio) {
      peer.audio.pause();
      peer.audio.srcObject = null;
      peer.audio.remove();
    }
    peers.delete(peerId);
  }

  function cleanupPeers() {
    for (const peerId of peers.keys()) closePeer(peerId);
  }

  function leaveRoom() {
    if (inRoom && socket && socket.connected) socket.emit('voice:leave');
    microphoneRequestId++;
    microphoneRequestPending = false;
    inRoom = false;
    cleanupPeers();
    stopLocalStream();
    updateControls();
  }

  function onDisconnect() {
    microphoneRequestId++;
    microphoneRequestPending = false;
    inRoom = false;
    cleanupPeers();
    stopLocalStream();
    updateControls();
  }

  function stopLocalStream() {
    const stream = localStream;
    localStream = null;
    micEnabled = false;
    if (stream) stream.getTracks().forEach(track => track.stop());
  }

  function onVoiceError(data) {
    showToast(data.message || 'Voice chat could not connect.', 'error');
  }

  function updateControls() {
    if (!micButton || !speakerButton) return;
    const supported = typeof RTCPeerConnection !== 'undefined';
    micButton.hidden = !inRoom;
    speakerButton.hidden = !inRoom;
    micButton.disabled = !inRoom || !supported || microphoneRequestPending;
    speakerButton.disabled = !inRoom || !supported;
    micButton.dataset.enabled = String(micEnabled);
    micButton.setAttribute('aria-pressed', String(micEnabled));
    micButton.setAttribute('aria-label', micEnabled ? 'Turn microphone off' : 'Turn microphone on');
    micButton.title = micEnabled ? 'Turn microphone off' : 'Turn microphone on';
    speakerButton.dataset.enabled = String(speakerEnabled);
    speakerButton.setAttribute('aria-pressed', String(speakerEnabled));
    speakerButton.setAttribute('aria-label', speakerEnabled ? 'Turn speaker off' : 'Turn speaker on');
    speakerButton.title = speakerEnabled ? 'Turn speaker off' : 'Turn speaker on';
    speakerIcon.textContent = speakerEnabled ? '🔊' : '🔇';
  }

  return { init, leaveRoom };
})();
