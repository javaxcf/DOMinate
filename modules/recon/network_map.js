// Discover local network IPs via WebRTC ICE candidates
(async function(args, report) {
  var ips = [];
  var seen = {};
  var timeout = (args && args.timeout) || 5000;

  function addIP(ip) {
    if (ip && !seen[ip]) {
      seen[ip] = true;
      ips.push(ip);
    }
  }

  function extractIPs(sdp) {
    if (!sdp) return;
    var lines = sdp.split('\n');
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();

      // candidate lines: a=candidate:... typ host/srflx/relay
      var candidateMatch = line.match(/a=candidate:.+?\s(\d+\.\d+\.\d+\.\d+)\s/);
      if (candidateMatch) {
        addIP(candidateMatch[1]);
      }

      // IPv6 candidates
      var ipv6Match = line.match(/a=candidate:.+?\s([0-9a-fA-F:]{6,})\s/);
      if (ipv6Match) {
        addIP(ipv6Match[1]);
      }

      // mDNS candidates (.local) - note them separately
      var mdnsMatch = line.match(/a=candidate:.+?\s([a-f0-9-]+\.local)\s/);
      if (mdnsMatch) {
        addIP(mdnsMatch[1]);
      }

      // connection line: c=IN IP4 x.x.x.x
      var connMatch = line.match(/c=IN\s+IP[46]\s+(\S+)/);
      if (connMatch && connMatch[1] !== '0.0.0.0') {
        addIP(connMatch[1]);
      }
    }
  }

  // Strategy 1: RTCPeerConnection with STUN
  var stunServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.services.mozilla.com' }
  ];

  var peers = [];

  function createPeer(config) {
    return new Promise(function(resolve) {
      try {
        var pc = new RTCPeerConnection(config);
        peers.push(pc);

        pc.onicecandidate = function(e) {
          if (e.candidate && e.candidate.candidate) {
            extractIPs(e.candidate.candidate);
          }
        };

        pc.onicegatheringstatechange = function() {
          if (pc.iceGatheringState === 'complete') {
            resolve();
          }
        };

        // Create a data channel to trigger candidate gathering
        pc.createDataChannel('probe');

        pc.createOffer().then(function(offer) {
          extractIPs(offer.sdp);
          return pc.setLocalDescription(offer);
        }).then(function() {
          if (pc.localDescription) {
            extractIPs(pc.localDescription.sdp);
          }
        }).catch(function() {
          resolve();
        });

        // Timeout fallback
        setTimeout(resolve, timeout);
      } catch(e) {
        resolve();
      }
    });
  }

  if (typeof RTCPeerConnection !== 'undefined') {
    var promises = [];

    // Try with STUN servers
    promises.push(createPeer({ iceServers: stunServers }));

    // Try without STUN (local candidates only)
    promises.push(createPeer({ iceServers: [] }));

    // Try with iceTransportPolicy: 'all'
    try {
      promises.push(createPeer({
        iceServers: stunServers,
        iceTransportPolicy: 'all'
      }));
    } catch(e) {}

    await Promise.all(promises);

    // Extract from local descriptions
    for (var i = 0; i < peers.length; i++) {
      try {
        if (peers[i].localDescription) {
          extractIPs(peers[i].localDescription.sdp);
        }
        peers[i].close();
      } catch(e) {}
    }
  }

  // Strategy 2: XMLHttpRequest to detect external IP via headers
  // (only works if there's a cooperative endpoint)

  // Classify IPs
  var classified = [];
  for (var j = 0; j < ips.length; j++) {
    var ip = ips[j];
    var type = 'unknown';

    if (ip.indexOf('.local') > -1) {
      type = 'mdns';
    } else if (/^10\./.test(ip)) {
      type = 'private_classA';
    } else if (/^172\.(1[6-9]|2[0-9]|3[01])\./.test(ip)) {
      type = 'private_classB';
    } else if (/^192\.168\./.test(ip)) {
      type = 'private_classC';
    } else if (/^169\.254\./.test(ip)) {
      type = 'link_local';
    } else if (/^127\./.test(ip)) {
      type = 'loopback';
    } else if (ip.indexOf(':') > -1) {
      type = 'ipv6';
    } else {
      type = 'public';
    }

    classified.push({
      ip: ip,
      type: type
    });
  }

  return {
    interfaces: classified,
    count: classified.length,
    hasWebRTC: typeof RTCPeerConnection !== 'undefined',
    url: window.location.href,
    timestamp: Date.now()
  };
})
