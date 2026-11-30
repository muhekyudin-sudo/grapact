/**
 * Validation Utilities
 */

function isValidPlayerName(name) {
  if (!name || typeof name !== 'string') return false;
  const trimmed = name.trim();
  return trimmed.length >= 1 && trimmed.length <= 15;
}

function isValidRoomId(roomId) {
  if (!roomId || typeof roomId !== 'string') return false;
  return /^[A-Z0-9]{6}$/.test(roomId.toUpperCase());
}

function sanitizeString(str, maxLength = 50) {
  if (typeof str !== 'string') return '';
  return str.trim().substring(0, maxLength).replace(/[<>]/g, '');
}

module.exports = { isValidPlayerName, isValidRoomId, sanitizeString };
