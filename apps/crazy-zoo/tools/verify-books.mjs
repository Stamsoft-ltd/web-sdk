// Feed decompressed publish files as JSONL via stdin (see README).
import { createInterface } from 'node:readline';
import assert from 'node:assert/strict';
import { readEvents } from '../src/game/contract.ts';
import { restore } from '../src/game/reducer.ts';
let count = 0;
for await (const line of createInterface({ input: process.stdin })) {
	const book = JSON.parse(line);
	const events = readEvents(book.events, book.payoutMultiplier);
	const frame = restore(events, events.length);
	assert.equal(frame.total, book.payoutMultiplier);
	assert.equal(frame.remaining, 0);
	count++;
}
assert.ok(count > 0);
console.log('Verified ' + count + ' rounds');
