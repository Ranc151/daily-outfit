import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { isNativeApp } from './http'

function isCancelError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /cancel/i.test(message)
}

/**
 * APK 内调起系统相机拍一张，返回 File 交给现有压缩/裁切流程。
 * 浏览器内返回 null，由页面回退到带 capture 的文件输入。
 */
export async function takePhoto(): Promise<File | null> {
  if (!isNativeApp()) return null
  try {
    const permission = await Camera.requestPermissions({ permissions: ['camera'] })
    if (permission.camera === 'denied') {
      throw new Error('没有相机权限，请在系统设置中允许「今天穿什么」使用相机')
    }
    const photo = await Camera.getPhoto({
      source: CameraSource.Camera,
      resultType: CameraResultType.Uri,
      quality: 90,
      correctOrientation: true,
      saveToGallery: false,
    })
    if (!photo.webPath) throw new Error('没有拿到照片')
    const blob = await fetch(photo.webPath).then((response) => response.blob())
    return new File([blob], `camera-${Date.now()}.${photo.format || 'jpeg'}`, {
      type: blob.type || 'image/jpeg',
    })
  } catch (error) {
    if (isCancelError(error)) return null
    throw error
  }
}
