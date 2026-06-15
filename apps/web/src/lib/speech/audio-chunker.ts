export class AudioChunker {
  private buffer: Float32Array[] = [];
  private totalLength = 0;
  private readonly minSamples: number;
  private readonly maxSamples: number;

  constructor(private sampleRate = 16000, minMs = 50, maxMs = 1000) {
    this.minSamples = (sampleRate * minMs) / 1000;
    this.maxSamples = (sampleRate * maxMs) / 1000;
  }

  push(chunk: Float32Array): Float32Array[] {
    this.buffer.push(chunk);
    this.totalLength += chunk.length;

    const result: Float32Array[] = [];
    while (this.totalLength >= this.minSamples) {
      // decide how many samples to send this frame
      const sendSamples = Math.min(this.totalLength, this.maxSamples);

      const frame = new Float32Array(sendSamples);
      let offset = 0;

      while (offset < sendSamples && this.buffer.length > 0) {
        const next = this.buffer[0];
        const needed = sendSamples - offset;

        if (next.length <= needed) {
          frame.set(next, offset);
          offset += next.length;
          this.buffer.shift();
        } else {
          frame.set(next.subarray(0, needed), offset);
          this.buffer[0] = next.subarray(needed);
          offset += needed;
        }
      }

      this.totalLength -= sendSamples;
      result.push(frame);
    }

    return result;
  }
}
