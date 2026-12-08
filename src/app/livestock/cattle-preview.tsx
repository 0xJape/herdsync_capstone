"use client";

import { ImagePlus, Pencil, X } from "lucide-react";
import { useEffect, useState, type ChangeEvent } from "react";
import ImageCropModal from "@/components/ui/image-crop-modal";
import { maxCattlePhotos } from "@/lib/livestock";

export const markingPresets = [
  { label: "Cream", value: "#f1eee5" },
  { label: "Natural brown", value: "#8b5e3c" },
  { label: "Black", value: "#202522" },
  { label: "White", value: "#fffaf0" },
  { label: "Red", value: "#a94a36" },
  { label: "Golden", value: "#c89442" },
];

type Props = {
  marking?: string;
  category?: string;
  photos?: string[];
  onPhotosChange?: (photos: string[]) => void | Promise<void>;
  onPhotoAdd?: (image: string) => Promise<void>;
  onEdit?: () => void;
  maxPhotos?: number;
};

export default function CattlePreview({ photos = [], onPhotosChange, onPhotoAdd, onEdit, maxPhotos = maxCattlePhotos }: Props) {
  const [error, setError] = useState("");
  const [localPhotos, setLocalPhotos] = useState(photos);
  const [activePhoto, setActivePhoto] = useState(0);
  const [pending, setPending] = useState<string[]>([]);
  const [editingPhotos, setEditingPhotos] = useState(false);
  const [failedPhotos, setFailedPhotos] = useState<Set<string>>(new Set());
  const currentPhotos = onPhotosChange || onPhotoAdd ? photos : localPhotos;

  useEffect(() => {
    if (currentPhotos.length < 2) return;
    const timer = window.setInterval(() => setActivePhoto((index) => (index + 1) % currentPhotos.length), 3500);
    return () => window.clearInterval(timer);
  }, [currentPhotos.length]);

  function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    const unsupported = selected.find((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type));
    if (unsupported) {
      setError(`${unsupported.name} has an unsupported format. Use JPEG, PNG, or WebP.`);
      event.target.value = "";
      return;
    }
    const oversized = selected.find((file) => file.size > 5 * 1024 * 1024);
    if (oversized) {
      setError(`${oversized.name} exceeds 5 MB. Choose a photo that is 5 MB or smaller.`);
      event.target.value = "";
      return;
    }
    setError("");
    const files = selected.slice(0, maxPhotos - currentPhotos.length);
    if (!files.length) return;
    Promise.all(files.map((file) => new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    }))).then(setPending).catch(() => setError("Selected photo could not be read. Try another file."));
    event.target.value = "";
  }

  async function saveCrop(image: string) {
    if (onPhotoAdd) {
      try { await onPhotoAdd(image); setPending((photos) => photos.slice(1)); }
      catch (cause) { setError(cause instanceof Error ? cause.message : "Photo save failed"); }
      return;
    }
    const next = [...currentPhotos, image];
    if (onPhotosChange) onPhotosChange(next); else setLocalPhotos(next);
    setPending((photos) => photos.slice(1));
  }

  const shownPhoto = currentPhotos[activePhoto] ?? currentPhotos[0];
  const markPhotoFailed = (photo: string) => setFailedPhotos((failed) => new Set(failed).add(photo));
  return <div className="cattle-preview photo-preview" aria-label="Cattle photos">
    <div className="photo-preview-main">{shownPhoto && !failedPhotos.has(shownPhoto) ? <img key={shownPhoto} className="photo-slide" src={shownPhoto} alt={`Cattle photo ${activePhoto + 1}`} onError={() => markPhotoFailed(shownPhoto)}/> : <div className="cow-placeholder"><img src="/icons/calf_icon.png" alt=""/><small>{shownPhoto ? "Photo unavailable" : "No photo added"}</small></div>}</div>
    <span className="photo-count">{currentPhotos.length}/{maxPhotos} photos</span>
    {currentPhotos.length > 1 && <div className="photo-dots" aria-label="Choose cattle photo">{currentPhotos.map((photo, index) => <button type="button" className={index === activePhoto ? "active" : ""} key={`${photo.slice(-16)}-${index}`} aria-label={`Show photo ${index + 1}`} onClick={() => setActivePhoto(index)}/>)}</div>}
    {!onPhotosChange && currentPhotos.length < maxPhotos && <label className="secondary-button photo-edit-button"><ImagePlus size={16}/> Add photo ({maxPhotos - currentPhotos.length} left)<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addPhotos}/></label>}
    {onPhotosChange && <div className="photo-preview-actions">
      {editingPhotos && currentPhotos.map((photo, index) => <div className="photo-thumb" key={`${photo.slice(-24)}-${index}`}>{failedPhotos.has(photo) ? <span className="photo-thumb-unavailable">Unavailable</span> : <img src={photo} alt={`Cattle photo ${index + 1}`} onError={() => markPhotoFailed(photo)}/>}<button type="button" aria-label={`Remove photo ${index + 1}`} onClick={async () => { try { await onPhotosChange(currentPhotos.filter((_, i) => i !== index)); } catch (cause) { setError(cause instanceof Error ? cause.message : "Photo removal failed"); } }}><X size={13}/></button></div>)}
      {editingPhotos && currentPhotos.length < maxPhotos && <label className="photo-add"><ImagePlus size={18}/><span>Add photo</span><small>Max 5 MB each</small><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addPhotos}/></label>}
      <button type="button" className="secondary-button photo-toggle-edit" aria-pressed={editingPhotos} onClick={() => setEditingPhotos((editing) => !editing)}>{!editingPhotos && <Pencil size={15}/>} {editingPhotos ? "Done" : "Edit photos"}</button>
    </div>}
    {error && <p className="cattle-error" role="alert">{error}</p>}
    {pending[0] && <ImageCropModal key={pending[0]} src={pending[0]} onCancel={() => setPending([])} onSave={saveCrop} description={`Frame this cattle photo before adding it.${pending.length > 1 ? ` ${pending.length} photos remaining.` : ""}`}/>} 
  </div>;
}
