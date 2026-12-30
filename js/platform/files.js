/**
 * Экспорт данных.
 * В Android — пишем JSON в кэш приложения и открываем системное меню «Поделиться»
 * (сохранить в файлы, отправить в мессенджер, на почту).
 * В браузере — обычное скачивание файла.
 */

import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { todayISO } from '../utils/date.js';

export async function exportDataFile(json) {
  const fileName = `antisub-${todayISO()}.json`;

  if (!Capacitor.isNativePlatform()) {
    downloadInBrowser(fileName, json);
    return 'downloaded';
  }

  await Filesystem.writeFile({
    path: fileName,
    data: json,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
    recursive: true,
  });

  const { uri } = await Filesystem.getUri({
    path: fileName,
    directory: Directory.Cache,
  });

  try {
    await Share.share({
      title: 'AntiSubscriptions',
      text: 'Резервная копия подписок',
      files: [uri],
      dialogTitle: 'Экспорт подписок',
    });
    return 'shared';
  } catch (error) {
    // Пользователь закрыл системный share-sheet — это не ошибка.
    if (/cancel/i.test(String(error?.message || ''))) return 'canceled';
    throw error;
  }
}

function downloadInBrowser(fileName, contents) {
  const blob = new Blob([contents], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
