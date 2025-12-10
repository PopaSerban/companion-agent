/**
 * Server-Sent Events (SSE) manager for streaming progress updates
 */
class SSEManager {
  constructor(res) {
    this.res = res;
    this.isConnected = true;

    // Set SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
    res.flushHeaders();

    // Handle client disconnect
    res.on('close', () => {
      this.isConnected = false;
      console.log('[SSE] Client disconnected');
    });
  }

  /**
   * Send SSE event
   * @param {string} event - Event name
   * @param {object|string} data - Event data
   * @returns {boolean} - True if sent, false if disconnected
   */
  send(event, data) {
    if (!this.isConnected) return false;

    try {
      const payload = typeof data === 'string' ? data : JSON.stringify(data);
      this.res.write(`event: ${event}\n`);
      this.res.write(`data: ${payload}\n\n`);
      return true;
    } catch (error) {
      console.error('[SSE] Send error:', error);
      this.isConnected = false;
      return false;
    }
  }

  /**
   * Close SSE connection
   */
  close() {
    if (this.isConnected) {
      this.send('close', { message: 'Stream ended' });
      this.res.end();
      this.isConnected = false;
    }
  }
}

module.exports = { SSEManager };
