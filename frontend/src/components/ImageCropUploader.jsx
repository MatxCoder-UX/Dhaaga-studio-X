import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Cropper from 'react-easy-crop'
import { ImagePlus, Link2, LoaderCircle, RotateCcw, Upload, X } from 'lucide-react'
import { apiUpload, resolveMediaUrl } from '../lib/api'
import FeedbackMessage from './FeedbackMessage'

const acceptedImageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']

const createCroppedImage = (imageSource, crop, aspect) => new Promise((resolve, reject) => {
  const image = new Image()
  image.onload = () => {
    const width = 1000
    const height = Math.round(width / aspect)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) {
      reject(new Error('Your browser could not prepare the cropped image.'))
      return
    }
    context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height)
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Your browser could not export the cropped image.'))
        return
      }
      resolve(blob)
    }, 'image/webp', 0.9)
  }
  image.onerror = () => reject(new Error('The selected image could not be opened.'))
  image.src = imageSource
})

const ImageCropUploader = ({
  value,
  onChange,
  uploadPath,
  aspect = 4 / 5,
  label = 'Product image',
  required = false,
  auth = true,
}) => {
  const [imageSource, setImageSource] = useState('')
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [pixelCrop, setPixelCrop] = useState(null)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (!imageSource) return undefined

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [imageSource])

  const selectImage = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    setError('')
    if (!file) return
    if (!acceptedImageTypes.includes(file.type)) {
      setError('Choose a JPG, PNG, WebP, or AVIF image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Choose an image smaller than 8 MB.')
      return
    }
    setImageSource(URL.createObjectURL(file))
    setCrop({ x: 0, y: 0 })
    setZoom(1)
  }

  const closeCrop = () => {
    if (imageSource) URL.revokeObjectURL(imageSource)
    setImageSource('')
    setPixelCrop(null)
  }

  const uploadCrop = async () => {
    if (!imageSource || !pixelCrop) {
      setError('Adjust the crop area before uploading.')
      return
    }
    setUploading(true)
    setError('')
    try {
      const croppedBlob = await createCroppedImage(imageSource, pixelCrop, aspect)
      const croppedFile = new File([croppedBlob], 'store-image.webp', { type: 'image/webp' })
      const result = await apiUpload(uploadPath, croppedFile, { auth })
      onChange(result.imageUrl || result.user?.avatarUrl)
      closeCrop()
    } catch (uploadError) {
      setError(uploadError.message)
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="image-crop-uploader">
      <label className="image-url-field">
        <span><Link2 size={14} /> {label} URL</span>
        <input type="text" required={required} value={value || ''} onChange={(event) => onChange(event.target.value)} placeholder="Paste an image URL or upload a file" />
      </label>
      <div className="image-upload-row">
        <label className="secondary-button image-upload-button">
          <Upload size={15} /> Upload & crop
          <input type="file" accept=".jpg,.jpeg,.png,.webp,.avif,image/jpeg,image/png,image/webp,image/avif" onChange={selectImage} />
        </label>
        {value && <img className="image-upload-preview" src={resolveMediaUrl(value)} alt={`${label} preview`} />}
        <small>JPG · PNG · WebP · AVIF, up to 8 MB</small>
      </div>
      {error && !imageSource && <FeedbackMessage message={error} onDismiss={() => setError('')} className="form-error image-upload-error" />}
      {imageSource && createPortal(
        <div className="crop-dialog-backdrop">
          <section className="crop-dialog" role="dialog" aria-modal="true" aria-label={`Crop ${label.toLowerCase()}`}>
            <header><span><ImagePlus size={16} /> Crop {label}</span><button type="button" className="icon-button" disabled={uploading} onClick={closeCrop} aria-label="Close crop dialog"><X size={18} /></button></header>
            <div className="crop-viewport">
              <Cropper
                image={imageSource}
                crop={crop}
                zoom={zoom}
                aspect={aspect}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={(_area, croppedAreaPixels) => setPixelCrop(croppedAreaPixels)}
              />
            </div>
            <div className="crop-controls"><label>Zoom <input type="range" min="1" max="3" step="0.05" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label><button type="button" className="text-button" onClick={() => { setCrop({ x: 0, y: 0 }); setZoom(1) }}><RotateCcw size={14} /> Reset crop</button></div>
            {error && imageSource && <FeedbackMessage message={error} onDismiss={() => setError('')} className="form-error" />}
            <footer><button type="button" className="secondary-button" disabled={uploading} onClick={closeCrop}>Cancel</button><button type="button" className="primary-button" disabled={uploading} onClick={uploadCrop}>{uploading ? <><LoaderCircle className="spin" size={15} /> Uploading…</> : 'Use this crop'}</button></footer>
          </section>
        </div>,
        document.body,
      )}
    </div>
  )
}

export default ImageCropUploader
