import { spawn } from 'child_process';

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    p.stderr.on('data', (d) => (stderr += d.toString()));
    p.on('error', reject);
    p.on('close', (code) => {
      if (code === 0) return resolve();
      reject(new Error(`${cmd} exited with ${code}: ${stderr}`.trim()));
    });
  });
}

/**
 * Склейка аудио поверх видео.
 * - Если аудио длиннее видео, видео будет удлинено (tpad) до длины аудио.
 * - Если видео длиннее аудио, видео обрежется по аудио (shortest).
 */
export async function mergeVideoAndAudio({ videoPath, audioPath, outPath }) {
  // Важно: используем -y чтобы перезаписывать при повторных прогонов.
  await run('ffmpeg', [
    '-y',
    '-i',
    videoPath,
    '-i',
    audioPath,
    '-filter_complex',
    '[0:v]tpad=stop_mode=clone:stop_duration=600[v]',
    '-map',
    '[v]',
    '-map',
    '1:a',
    '-shortest',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    outPath
  ]);
}

