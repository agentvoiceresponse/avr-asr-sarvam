/**
 * index.js
 * This file is the main entry point for the application using Sarvam Speech-to-Text.
 * @author Agent Voice Response <info@agentvoiceresponse.com>
 * @see https://www.agentvoiceresponse.com
 */
const express = require('express');
const WebSocket = require('ws');

require('dotenv').config();

const app = express();

/**
 * Handles an audio stream from the client and uses Sarvam WebSocket API
 * to recognize the speech and stream the transcript back to the client.
 *
 * @param {Object} req - The Express request object
 * @param {Object} res - The Express response object
 */
const handleAudioStream = async (req, res) => {

  const baseUrl = process.env.SARVAM_WEBSOCKET_URL || 'wss://api.sarvam.ai/speech-to-text/ws';

  const params = new URLSearchParams({
    'language-code': process.env.SARVAM_SPEECH_RECOGNITION_LANGUAGE || 'en-IN',
    model: process.env.SARVAM_SPEECH_RECOGNITION_MODEL || 'saarika:v2.5',
    mode: process.env.SARVAM_SPEECH_RECOGNITION_MODE || 'transcribe',
    sample_rate: 8000,
    input_audio_codec: 'pcm_s16le',
  });

  const url = `${baseUrl}?${params.toString()}`;

  let sarvamWs;
  try {
    // Create WebSocket connection to Sarvam
    sarvamWs = new WebSocket(url, {
      headers: {
        'Api-Subscription-Key': process.env.SARVAM_API_KEY,
      }
    });

    sarvamWs.on('open', () => {
      console.log('Sarvam WebSocket Connection Opened');
    });

    sarvamWs.on('message', (data) => {
      try {
        const response = JSON.parse(data.toString());
        switch (response.type) {
          case 'data':
            console.log('Data:', response.data.transcript);
            res.write(response.data.transcript);
            break;
          case 'error':
            console.error('Error:', response.data.message);
            res.status(500).json({ message: response.data.message });
            break;
          default:
            console.log('Unknown message type from Sarvam:', response);
            break;
        }

      } catch (err) {
        console.error('Error parsing Sarvam response:', err);
      }
    });

    sarvamWs.on('close', () => {
      console.log('Sarvam WebSocket Connection Closed');
      res.end();
    });

    sarvamWs.on('error', (error) => {
      console.error('Sarvam WebSocket Error:', error);
      res.status(500).json({ message: 'Sarvam WebSocket error' });
      res.end();
    });

    // Set up SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    // Stream audio data to Sarvam
    req.on('data', (chunk) => {
      if (sarvamWs && sarvamWs.readyState === WebSocket.OPEN) {
        sarvamWs.send(JSON.stringify({
          audio: {
            data: Buffer.from(chunk).toString('base64'),
            sample_rate: "8000",
            encoding: "audio/wav"
          }
        })) ;
      }
    });

    req.on('end', () => {
      console.log('Audio stream ended');
      if (sarvamWs && sarvamWs.readyState === WebSocket.OPEN) {
        sarvamWs.close();
      }
    });

    req.on('error', (err) => {
      console.error('Error receiving audio stream:', err);
      if (sarvamWs && sarvamWs.readyState === WebSocket.OPEN) {
        sarvamWs.close();
      }
    });
  } catch (err) {
    console.error('Error handling audio stream:', err);
    if (sarvamWs) {
      sarvamWs.close();
    }
    res.status(500).json({ message: err.message });
  }
};

app.post('/speech-to-text-stream', handleAudioStream);

const port = process.env.PORT || 6050;
app.listen(port, () => {
  console.log(`Sarvam Audio endpoint listening on port ${port}`);
});
