/*
 * Socket Handler Dependencies & Sanitization Utilities
 * Connects database persistence, anti-spam rate limiting, HTML entity escaping,
 * and strict URL/upload path checks before broadcasting untrusted client inputs.
 */
const db = require('./db');
const rateLimiter = require('./rateLimiter');

// Simple HTML escaping to prevent XSS
function sanitizeText(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Strict upload path check to prevent arbitrary URL injection
function sanitizeUploadUrl(url) {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  return /^\/uploads\/[a-zA-Z0-9_.-]+\.(webp|gif|png|jpg|jpeg)$/.test(trimmed) ? trimmed : null;
}

// Validates saved profile avatar URLs (server /uploads path or compact raster WebP/JPEG/PNG data URI)
function sanitizeAvatarUrl(url) {
  return db.sanitizeAvatarUrl(url);
}

const activeSockets = new Map(); // socket.id -> { userId, username, color, avatarUrl, userIcon, streakMinutes, clientToken, ip }
const typingUsers = new Map(); // clientToken -> { username, expiresAt }
const streakSessions = new Map(); // clientToken -> { userId, elapsedMs, lastTickAt, connectedSockets: Set<string>, disconnectedAt, lastEmittedMinutes }

const STREAK_MINUTE_MS = 60000;
const STREAK_RECONNECT_GRACE_MS = 5 * 60 * 1000;

function computeStreakMinutes(elapsedMs) {
  return Math.max(0, Math.floor((Number(elapsedMs) || 0) / STREAK_MINUTE_MS));
}

/*
 * Room Presence & Typing Indicator Broadcasters
 * Deduplicates connected clients by clientToken so multi-tab users count once,
 * and cleans up expired typing states on a fixed 3-second heartbeat interval.
 */
module.exports = function registerSocketHandlers(io, releaseInfo = null) {
  function tickStreakSessions() {
    const now = Date.now();
    for (const [token, entry] of streakSessions.entries()) {
      if (entry.connectedSockets.size > 0) {
        const delta = Math.max(0, Math.min(15000, now - entry.lastTickAt));
        entry.elapsedMs += delta;
        entry.lastTickAt = now;
        const minutes = computeStreakMinutes(entry.elapsedMs);
        if (minutes > entry.lastEmittedMinutes) {
          entry.lastEmittedMinutes = minutes;
          for (const sid of entry.connectedSockets) {
            const s = activeSockets.get(sid);
            if (s) s.streakMinutes = minutes;
            io.to(sid).emit('streak:update', { streakMinutes: minutes });
          }
          if (entry.userId) {
            io.emit('streak:user_update', { userId: entry.userId, streakMinutes: minutes });
          }
        }
      } else if (entry.disconnectedAt && (now - entry.disconnectedAt > STREAK_RECONNECT_GRACE_MS)) {
        streakSessions.delete(token);
      }
    }
  }

  const streakTickTimer = setInterval(tickStreakSessions, 5000);
  if (typeof streakTickTimer.unref === 'function') {
    streakTickTimer.unref();
  }

  function broadcastPresence() {
    // Unique user tokens to avoid counting multiple tabs as separate people
    const uniqueTokens = new Set();
    const roster = [];

    for (const user of activeSockets.values()) {
      if (user.clientToken && !uniqueTokens.has(user.clientToken)) {
        uniqueTokens.add(user.clientToken);
        const streakEntry = streakSessions.get(user.clientToken);
        const streakMinutes = streakEntry ? computeStreakMinutes(streakEntry.elapsedMs) : (user.streakMinutes || 0);
        roster.push({
          username: user.username,
          color: user.color,
          avatarUrl: user.avatarUrl || null,
          userIcon: user.userIcon || db.pickDefaultUserIcon(user.userId || user.username),
          streakMinutes,
          userId: user.userId
        });
      }
    }

    io.emit('presence:update', {
      onlineCount: Math.max(1, uniqueTokens.size || activeSockets.size),
      users: roster.slice(0, 30) // sample of active users
    });
  }

  function broadcastTyping() {
    const now = Date.now();
    const names = [];
    for (const [token, data] of typingUsers.entries()) {
      if (data.expiresAt > now) {
        names.push(data.username);
      } else {
        typingUsers.delete(token);
      }
    }
    io.emit('typing:update', { typingUsers: names.slice(0, 5) });
  }

  // Periodic cleanup for expired typing indicators
  const typingTimer = setInterval(broadcastTyping, 3000);
  if (typeof typingTimer.unref === 'function') {
    typingTimer.unref();
  }

  /*
   * Per-Connection Event Lifecycle
   * Authenticates guest profiles (name, color, avatarUrl), dispatches chat
   * messages with rate-limit/mood checks, toggles reactions, and cleans up disconnects.
   */
  io.on('connection', (socket) => {
    // Emit authoritative server release info so open tabs detect updates immediately
    if (releaseInfo) {
      socket.emit('world:version', releaseInfo);
    }

    // Parse client IP safely handling reverse proxy headers (e.g. Render, Railway, Cloudflare)
    const rawXForwardedFor = socket.handshake.headers['x-forwarded-for'];
    const clientIP = rawXForwardedFor
      ? String(rawXForwardedFor).split(',')[0].trim()
      : (socket.handshake.address || 'unknown_ip');

    // Handle guest join
    socket.on('auth:guest_join', (data = {}) => {
      let rawUsername = (data.username || '').toString().trim();
      let username = sanitizeText(rawUsername);
      if (!username || username.length === 0) {
        username = 'Guest#' + Math.floor(1000 + Math.random() * 9000);
      } else if (username.length > 24) {
        username = username.substring(0, 24);
      }

      const clientToken = data.clientToken || 'guest_' + Math.random().toString(36).substring(2, 9);

      // Strict hex color validation to eliminate CSS/attribute injection
      const colorRegex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
      const color = (data.color && colorRegex.test(String(data.color).trim()))
        ? String(data.color).trim()
        : '#38bdf8';

      const avatarUrl = sanitizeAvatarUrl(data.avatarUrl);
      const userId = data.userId || 'usr_' + clientToken.substring(0, 8);
      const rawUserIcon = typeof data.userIcon === 'string' ? data.userIcon.trim() : '';
      const userIcon = db.ALLOWED_USER_ICONS.includes(rawUserIcon)
        ? rawUserIcon
        : db.pickDefaultUserIcon(userId || username);

      const now = Date.now();
      let streakEntry = streakSessions.get(clientToken);
      if (streakEntry && streakEntry.disconnectedAt && (now - streakEntry.disconnectedAt > STREAK_RECONNECT_GRACE_MS)) {
        streakEntry = null;
      }
      if (!streakEntry) {
        streakEntry = {
          userId,
          elapsedMs: 0,
          lastTickAt: now,
          connectedSockets: new Set(),
          disconnectedAt: null,
          lastEmittedMinutes: 0
        };
        streakSessions.set(clientToken, streakEntry);
      } else {
        streakEntry.userId = userId;
        streakEntry.disconnectedAt = null;
        if (streakEntry.connectedSockets.size === 0) {
          streakEntry.lastTickAt = now;
        }
      }
      streakEntry.connectedSockets.add(socket.id);
      const streakMinutes = computeStreakMinutes(streakEntry.elapsedMs);

      const session = {
        userId,
        username,
        color,
        avatarUrl,
        userIcon,
        streakMinutes,
        clientToken,
        ip: clientIP
      };

      activeSockets.set(socket.id, session);
      socket.emit('streak:update', { streakMinutes });

      // Send recent history to newly connected client
      const history = db.getRecentMessages(60);
      socket.emit('world:history', history);

      // Send presence update to all
      broadcastPresence();
    });

    // Handle chat message
    socket.on('chat:send', (payload = {}) => {
      const session = activeSockets.get(socket.id);
      if (!session) {
        return socket.emit('chat:error', { message: 'Session not initialized. Please refresh.' });
      }

      const rawText = (payload.text || '').toString();
      const imageUrl = sanitizeUploadUrl(payload.imageUrl);

      // 1. Validation: either text or image must be provided
      if (!rawText.trim() && !imageUrl) {
        return socket.emit('chat:error', { message: 'Message cannot be empty.' });
      }

      // 2. Character limit enforcement (350 characters max)
      if (rawText.length > 350) {
        return socket.emit('chat:error', {
          message: `Character limit exceeded! Max 350 characters (yours was ${rawText.length}).`
        });
      }

      // 3. Text Rate Limit (Slowmode) - Enforce on both clientToken and real IP
      if (rawText.trim()) {
        const tokenCheck = rateLimiter.checkTextLimit(session.clientToken);
        if (!tokenCheck.allowed) {
          return socket.emit('chat:error', {
            message: tokenCheck.reason,
            cooldown: tokenCheck.waitSeconds,
            type: 'slowmode'
          });
        }

        const ipCheck = rateLimiter.checkTextLimit(session.ip);
        if (!ipCheck.allowed) {
          return socket.emit('chat:error', {
            message: ipCheck.reason,
            cooldown: ipCheck.waitSeconds,
            type: 'slowmode'
          });
        }

        // 4. Duplicate Check
        const dupToken = rateLimiter.checkDuplicate(session.clientToken, rawText);
        if (dupToken.duplicate) {
          return socket.emit('chat:error', { message: dupToken.reason, type: 'duplicate' });
        }
        const dupIp = rateLimiter.checkDuplicate(session.ip, rawText);
        if (dupIp.duplicate) {
          return socket.emit('chat:error', { message: dupIp.reason, type: 'duplicate' });
        }

        // Record text in rate limiter for both token and IP
        rateLimiter.recordText(session.clientToken, rawText);
        rateLimiter.recordText(session.ip, rawText);
      }

      const cleanText = sanitizeText(rawText);
      const styleVariant = db.ALLOWED_STYLE_VARIANTS.includes(payload.styleVariant)
        ? payload.styleVariant
        : 'default';

      // Enforce dedicated 5-second cooldown when sending a Message Card Mood animation
      if (styleVariant !== 'default') {
        const moodTokenCheck = rateLimiter.checkMoodLimit(session.clientToken);
        if (!moodTokenCheck.allowed) {
          return socket.emit('chat:error', {
            message: moodTokenCheck.reason,
            moodCooldown: moodTokenCheck.waitSeconds,
            type: 'mood_cooldown'
          });
        }
        const moodIpCheck = rateLimiter.checkMoodLimit(session.ip);
        if (!moodIpCheck.allowed) {
          return socket.emit('chat:error', {
            message: moodIpCheck.reason,
            moodCooldown: moodIpCheck.waitSeconds,
            type: 'mood_cooldown'
          });
        }
        rateLimiter.recordMood(session.clientToken);
        rateLimiter.recordMood(session.ip);
      }

      // Resolve reply context if replyToId is provided
      let replyToData = null;
      if (payload.replyToId && typeof payload.replyToId === 'string') {
        const targetMsg = db.getMessageById(payload.replyToId);
        if (targetMsg) {
          replyToData = {
            id: targetMsg.id,
            username: targetMsg.username,
            color: targetMsg.color,
            text: targetMsg.text ? targetMsg.text.substring(0, 100) : '',
            imageUrl: targetMsg.imageUrl || null
          };
        }
      }

      const streakEntry = streakSessions.get(session.clientToken);
      let liveStreakMinutes = session.streakMinutes || 0;
      if (streakEntry) {
        const now = Date.now();
        const delta = Math.max(0, Math.min(15000, now - streakEntry.lastTickAt));
        streakEntry.elapsedMs += delta;
        streakEntry.lastTickAt = now;
        liveStreakMinutes = computeStreakMinutes(streakEntry.elapsedMs);
        session.streakMinutes = liveStreakMinutes;
      }

      // 5. Save to database
      const savedMessage = db.addMessage({
        userId: session.userId,
        username: session.username,
        color: session.color,
        avatarUrl: session.avatarUrl || null,
        userIcon: session.userIcon,
        streakMinutes: liveStreakMinutes,
        text: cleanText,
        imageUrl,
        styleVariant,
        replyTo: replyToData
      });

      // Clear typing indicator for this user immediately
      typingUsers.delete(session.clientToken);
      broadcastTyping();

      // 6. Broadcast to ALL connected clients in the world!
      io.emit('chat:broadcast', savedMessage);
    });

    // Handle animated message reaction toggle
    let lastReactAt = 0;
    socket.on('chat:react', (payload = {}) => {
      const session = activeSockets.get(socket.id);
      if (!session) return;

      const now = Date.now();
      if (now - lastReactAt < 120) return; // Lightweight flood throttle
      lastReactAt = now;

      const messageId = typeof payload.messageId === 'string' ? payload.messageId.trim() : '';
      const reaction = typeof payload.reaction === 'string' ? payload.reaction.trim() : '';
      if (!messageId || !db.ALLOWED_REACTIONS.includes(reaction)) return;

      const updated = db.toggleReaction(messageId, reaction, session.userId, {
        username: session.username,
        color: session.color,
        userIcon: session.userIcon,
        avatarUrl: session.avatarUrl || null
      });
      if (updated) {
        io.emit('chat:reaction_update', updated);
      }
    });

    // Handle owner-only message deletion
    socket.on('chat:delete', (payload = {}) => {
      const session = activeSockets.get(socket.id);
      if (!session) {
        return socket.emit('chat:error', { message: 'Session not initialized. Please refresh.' });
      }

      const messageId = typeof payload.messageId === 'string' ? payload.messageId.trim() : '';
      if (!messageId) return;

      const result = db.deleteMessage(messageId, session.userId);
      if (!result.deleted) {
        if (result.reason === 'forbidden') {
          return socket.emit('chat:error', { message: 'You can only delete your own messages.' });
        }
        return socket.emit('chat:error', { message: 'That message could not be found or was already removed.' });
      }

      io.emit('chat:deleted', { messageId: result.messageId });
    });

    // Handle typing status
    socket.on('typing:update', ({ isTyping } = {}) => {
      const session = activeSockets.get(socket.id);
      if (!session) return;

      if (isTyping) {
        typingUsers.set(session.clientToken, {
          username: session.username,
          expiresAt: Date.now() + 4000
        });
      } else {
        typingUsers.delete(session.clientToken);
      }
      broadcastTyping();
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      const session = activeSockets.get(socket.id);
      if (session) {
        typingUsers.delete(session.clientToken);
        const streakEntry = streakSessions.get(session.clientToken);
        if (streakEntry) {
          streakEntry.connectedSockets.delete(socket.id);
          if (streakEntry.connectedSockets.size === 0) {
            const now = Date.now();
            const delta = Math.max(0, Math.min(15000, now - streakEntry.lastTickAt));
            streakEntry.elapsedMs += delta;
            streakEntry.lastTickAt = now;
            streakEntry.disconnectedAt = now;
          }
        }
      }
      activeSockets.delete(socket.id);
      broadcastPresence();
      broadcastTyping();
    });
  });
};
