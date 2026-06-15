class PCMProcessor extends AudioWorkletProcessor {
    process(inputs, outputs, parameters) {
      const input = inputs[0];
      if (input.length > 0) {
        const channelData = input[0]; // Float32Array
        this.port.postMessage(channelData);
      }
      return true; // keep processor alive
    }
  }
  
  registerProcessor("pcm-processor", PCMProcessor);