/**
 * Escaping and sanitization utilities for safe HTML, text, and JSON-LD output.
 * Zero external dependencies.
 */

const HTML_ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/**
 * Escape text for safe insertion into HTML text nodes or quoted attributes.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

/**
 * Strip ASCII control characters (except optional newlines) and collapse
 * carriage returns so plain-text credit lines stay clean and predictable.
 * @param {unknown} value
 * @returns {string}
 */
export function sanitizeSingleLine(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Serialize a value as pretty JSON that is safe to embed inside an HTML
 * `<script type="application/ld+json">` tag without allowing `</script>` or
 * HTML comment (`<!--`) breakout.
 * @param {unknown} value
 * @param {number} [indent=2]
 * @returns {string}
 */
export function safeJsonLdStringify(value, indent = 2) {
  const json = JSON.stringify(value, null, indent);
  if (json === undefined) return "{}";
  return json
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
