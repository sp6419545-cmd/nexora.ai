import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChunkedFirestoreUrl,
  dataUrlToUint8Array,
  isChunkedFirestoreUrl,
  parseChunkedFirestoreUrl,
  reassembleChunks,
  splitDataUrlIntoChunks,
  stripUndefinedFields,
} from './mediaChunkUtils';

test('chunked firestore URL builder and parser roundtrip cleanly', () => {
  const url = buildChunkedFirestoreUrl('adminPdfs', 'pdf_12345');
  assert.equal(url, 'firestore-chunked://adminPdfs/pdf_12345');
  assert.equal(isChunkedFirestoreUrl(url), true);
  assert.deepEqual(parseChunkedFirestoreUrl(url), {
    collectionName: 'adminPdfs',
    docId: 'pdf_12345',
  });

  const chatUrl = buildChunkedFirestoreUrl('chats', 'uid1_uid2', 'att_9988');
  assert.equal(chatUrl, 'firestore-chunked://chats/uid1_uid2/att_9988');
  assert.deepEqual(parseChunkedFirestoreUrl(chatUrl), {
    collectionName: 'chats',
    docId: 'uid1_uid2',
    subId: 'att_9988',
  });

  assert.equal(isChunkedFirestoreUrl('https://firebasestorage.googleapis.com/file.pdf'), false);
  assert.equal(parseChunkedFirestoreUrl('firestore-chunked://unknown/123'), null);
});

test('splitDataUrlIntoChunks and reassembleChunks preserve exact payload regardless of chunk order', () => {
  const sample = 'data:application/pdf;base64,' + 'ABCD1234'.repeat(50);
  const parts = splitDataUrlIntoChunks(sample, 64);
  assert.ok(parts.length > 1);
  const shuffled = parts.map((data, index) => ({ index, data })).reverse();
  assert.equal(reassembleChunks(shuffled), sample);
});

test('stripUndefinedFields removes undefined keys while preserving booleans, zeros, and empty strings', () => {
  const input = {
    title: 'Optics',
    chapter: '',
    subjectId: undefined,
    isPublished: false,
    version: 0,
    topic: undefined,
  };
  assert.deepEqual(stripUndefinedFields(input), {
    title: 'Optics',
    chapter: '',
    isPublished: false,
    version: 0,
  });
});

test('dataUrlToUint8Array decodes base64 PDF header accurately', () => {
  const sampleText = '%PDF-1.4\n%NEXORA';
  const base64 = Buffer.from(sampleText, 'utf-8').toString('base64');
  const dataUrl = `data:application/pdf;base64,${base64}`;
  const { mimeType, bytes } = dataUrlToUint8Array(dataUrl);
  assert.equal(mimeType, 'application/pdf');
  assert.equal(Buffer.from(bytes).toString('utf-8'), sampleText);
});
