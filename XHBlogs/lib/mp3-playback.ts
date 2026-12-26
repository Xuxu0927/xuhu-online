import {readSync} from 'node:fs';

const mpeg1Kbps = [0,32,40,48,56,64,80,96,112,128,160,192,224,256,320];
const mpeg2Kbps = [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];

// Require MPEG Layer III with a known frame length. Bitrate and padding may
// change between frames (VBR and Xing/Info are common on the first frame).
function frame(bytes:Buffer, at:number) {
  if (at+4>bytes.length || bytes[at]!==0xff || (bytes[at+1]&0xe6)!==0xe2) return;
  const version=(bytes[at+1]>>3)&3;
  const rateIndex=(bytes[at+2]>>2)&3;
  const bitrate=(version===3 ? mpeg1Kbps : mpeg2Kbps)[bytes[at+2]>>4];
  if (version===1 || rateIndex===3 || !bitrate || (bytes[at+3]&3)===2) return;
  const rate=[44100,48000,32000][rateIndex]/(version===3 ? 1 : version===2 ? 2 : 4);
  const padding=(bytes[at+2]>>1)&1;
  return {rate,length:Math.floor((version===3 ? 144000 : 72000)*bitrate/rate)+padding};
}

/** A playback-only view of the original file. Never scan artwork for sync
 * bytes or skip an audio frame. Unrecognized layouts use the whole file. */
export function mp3PlaybackOffset(fd:number, size:number):number {
  const header=Buffer.alloc(10);
  if (size<10 || readSync(fd,header,0,10,0)!==10 || header.toString('latin1',0,3)!=='ID3') return 0;
  const version=header[3], flags=header[5];
  if ((version!==3 && version!==4) || header[4]!==0 || (flags & (version===4 ? 0x0f : 0x1f))) return 0;

  let tagSize=0;
  for (const byte of header.subarray(6)) {
    if (byte>=128) return 0;
    tagSize=tagSize*128+byte;
  }
  const footer=flags&0x10 ? 10 : 0;
  const offset=10+tagSize+footer;
  if (tagSize===0 || offset+8>size) return 0;

  // The longest supported frame is 1441 bytes. Read two headers and an
  // optional ID3v2.4 footer in one bounded probe, even for multi-MB covers.
  const probe=Buffer.alloc(Math.min(footer+1441+4,size-offset+footer));
  if (readSync(fd,probe,0,probe.length,offset-footer)!==probe.length) return 0;
  if (footer && (probe.toString('latin1',0,3)!=='3DI' || !probe.subarray(3,10).equals(header.subarray(3)))) return 0;
  const first=frame(probe,footer);
  if (!first) return 0;
  const second=frame(probe,footer+first.length);
  if (!second || first.rate!==second.rate || offset+first.length+second.length>size) return 0;
  return offset;
}
