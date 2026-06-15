/**
 * WAV file utilities for creating WAV files from PCM audio data
 */

export interface WavConfig {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
}

/**
 * Create WAV file header
 * @param sampleRate - Sample rate in Hz
 * @param channels - Number of audio channels
 * @param dataLength - Length of audio data in bytes
 * @param bitsPerSample - Bits per sample (16 for 16-bit audio)
 * @returns Buffer containing WAV header
 */
export function createWavHeader(
  sampleRate: number,
  channels: number,
  dataLength: number,
  bitsPerSample: number = 16
): ArrayBuffer {
  const buffer = new ArrayBuffer(44);
  const view = new DataView(buffer);

  // RIFF header
  view.setUint32(0, 0x52494646, false); // "RIFF"
  view.setUint32(4, 36 + dataLength, true); // File size - 8
  view.setUint32(8, 0x57415645, false); // "WAVE"

  // fmt chunk
  view.setUint32(12, 0x666d7420, false); // "fmt "
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, channels, true); // Number of channels
  view.setUint32(24, sampleRate, true); // Sample rate
  view.setUint32(28, sampleRate * channels * (bitsPerSample / 8), true); // Byte rate
  view.setUint16(32, channels * (bitsPerSample / 8), true); // Block align
  view.setUint16(34, bitsPerSample, true); // Bits per sample

  // data chunk
  view.setUint32(36, 0x64617461, false); // "data"
  view.setUint32(40, dataLength, true); // Data size

  return buffer;
}

/**
 * Convert Float32Array PCM data to Int16Array for WAV file
 * @param float32Data - PCM data as Float32Array (values between -1 and 1)
 * @returns Int16Array suitable for WAV file
 */
export function float32ToInt16(float32Data: Float32Array): Int16Array {
  const int16Data = new Int16Array(float32Data.length);
  for (let i = 0; i < float32Data.length; i++) {
    // Clamp values to [-1, 1] and convert to 16-bit integer
    const clampedValue = Math.max(-1, Math.min(1, float32Data[i]));
    int16Data[i] = clampedValue * 0x7fff;
  }
  return int16Data;
}

/**
 * Create a complete WAV file from PCM data chunks
 * @param pcmChunks - Array of Float32Array PCM data chunks
 * @param config - WAV configuration
 * @returns Blob containing complete WAV file
 */
export function createWavFile(
  pcmChunks: Float32Array[],
  config: WavConfig
): Blob {
  // Calculate total samples
  const totalSamples = pcmChunks.reduce((sum, chunk) => sum + chunk.length, 0);

  // Combine all PCM data
  const combinedPcmData = new Float32Array(totalSamples);
  let offset = 0;
  for (const chunk of pcmChunks) {
    combinedPcmData.set(chunk, offset);
    offset += chunk.length;
  }

  // Convert to 16-bit integers
  const int16Data = float32ToInt16(combinedPcmData);
  const dataLength = int16Data.length * 2; // 2 bytes per sample

  // Create WAV header
  const header = createWavHeader(
    config.sampleRate,
    config.channels,
    dataLength,
    config.bitsPerSample
  );

  // Combine header and data
  // Ensure we pass an ArrayBuffer (not ArrayBufferLike) to Blob
  const pcmArrayBuffer = new ArrayBuffer(int16Data.byteLength);
  new Uint8Array(pcmArrayBuffer).set(new Uint8Array(int16Data.buffer));
  return new Blob([header, pcmArrayBuffer], { type: "audio/wav" });
}

/**
 * Create a WAV recorder that collects PCM data and creates WAV files
 */
export class WavRecorder {
  private pcmChunks: Float32Array[] = [];
  private config: WavConfig;

  constructor(
    sampleRate: number = 16000,
    channels: number = 1,
    bitsPerSample: number = 16
  ) {
    this.config = {
      sampleRate,
      channels,
      bitsPerSample,
    };
  }

  /**
   * Add PCM data chunk to the recorder
   * @param chunk - PCM data as Float32Array
   */
  addChunk(chunk: Float32Array): void {
    // Create a copy of the chunk to avoid reference issues
    this.pcmChunks.push(new Float32Array(chunk));
  }

  /**
   * Get the current recording as a WAV file
   * @returns Blob containing WAV file, or null if no data recorded
   */
  getWavBlob(): Blob | null {
    if (this.pcmChunks.length === 0) {
      return null;
    }

    return createWavFile(this.pcmChunks, this.config);
  }

  /**
   * Get recording duration in seconds
   * @returns Duration in seconds
   */
  getDuration(): number {
    const totalSamples = this.pcmChunks.reduce(
      (sum, chunk) => sum + chunk.length,
      0
    );
    return totalSamples / this.config.sampleRate;
  }

  /**
   * Clear recorded data
   */
  clear(): void {
    this.pcmChunks = [];
  }

  /**
   * Get configuration
   */
  getConfig(): WavConfig {
    return { ...this.config };
  }
}
