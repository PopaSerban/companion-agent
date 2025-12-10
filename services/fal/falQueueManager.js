/**
 * Dynamic worker pool with no dead time
 * Processes tasks with configurable concurrency
 */
class FalQueueManager {
  constructor(concurrency = 10) {
    this.concurrency = concurrency;
    this.queue = null; // Will be initialized async
    this.initPromise = this._initQueue();
    
    this.metrics = {
      completed: 0,
      failed: 0,
      inProgress: 0
    };
  }

  async _initQueue() {
    const { default: PQueue } = await import('p-queue');
    this.queue = new PQueue({
      concurrency: this.concurrency,
      autoStart: true,
      throwOnTimeout: false
    });
  }

  async _ensureInitialized() {
    if (!this.queue) {
      await this.initPromise;
    }
  }

  /**
   * Add task to queue
   * @param {Function} taskFn - Async function to execute
   * @param {object} metadata - Metadata for tracking
   * @returns {Promise<{success: boolean, result?: any, error?: Error, metadata: object}>}
   */
  async addTask(taskFn, metadata = {}) {
    await this._ensureInitialized();
    
    return this.queue.add(async () => {
      this.metrics.inProgress++;

      try {
        const result = await taskFn();
        this.metrics.completed++;
        this.metrics.inProgress--;
        return { success: true, result, metadata };
      } catch (error) {
        this.metrics.failed++;
        this.metrics.inProgress--;
        return { success: false, error, metadata };
      }
    });
  }

  /**
   * Get current queue metrics
   */
  getMetrics() {
    if (!this.queue) {
      return {
        completed: this.metrics.completed,
        failed: this.metrics.failed,
        inProgress: this.metrics.inProgress,
        pending: 0,
        remaining: 0
      };
    }
    
    return {
      completed: this.metrics.completed,
      failed: this.metrics.failed,
      inProgress: this.metrics.inProgress,
      pending: this.queue.pending,
      remaining: this.queue.size + this.queue.pending
    };
  }

  /**
   * Wait for all tasks to complete
   */
  async onIdle() {
    await this._ensureInitialized();
    return this.queue.onIdle();
  }
}

module.exports = { FalQueueManager };
