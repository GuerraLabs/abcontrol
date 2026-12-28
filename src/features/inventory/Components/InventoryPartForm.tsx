'use client'

import { interactiveRow } from '@/lib/interactive-row'
import { useState, useRef, useCallback, useEffect } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from 'sonner'
import { useGlassModal } from '@/components/glass-modal'
import {
  createInventoryPart,
  updateInventoryPart,
  deleteOrphanedUploads,
} from '../Actions/inventoryActions'
import { aiAnalyzePartImage } from '../Actions/aiAnalyzePartImage'
import { IncludedAiNotice, useAiSurface } from '@/features/ai/Components/IncludedAi'
import { handleGated } from '@/components/upgrade-gate'
import { Camera, History, ImageIcon, Loader2, Plus, Sparkles, Upload, X } from 'lucide-react'
import { compressImage } from '@/lib/compress-image'
import { CatalogSelect } from '@/features/inventory/Components/CatalogSelect'
import { usePartCategoryLabel } from '@/features/inventory/Components/usePartCategoryLabel'
import { usePartFormOptions } from '@/features/inventory/Components/usePartFormOptions'
import { markupPercentForPart, priceWithMarkup } from '@/features/inventory/Lib/partMarkups'
import { UnitCombobox } from '@/features/inventory/Components/UnitCombobox'
import { clearableInput } from '@/lib/clearable'
import { TagInput } from '@/components/tag-input'
import { useServiceType } from '@/components/service-type-context'
import { CameraPhotoDialog } from '@/components/camera-photo-dialog'
import { useNativeCamera } from '@/hooks/use-native-camera'
import {
  MAX_PART_TAGS,
  MAX_TAG_LENGTH,
  normalizePartTags,
  splitTagInput,
} from '@/features/inventory/Lib/partTags'

interface InventoryPartFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Workshop-wide unit pre-filled on new parts (inventory.defaultUnit). */
  defaultUnit?: string
  /** workshop.unitSystem — orders the unit suggestions metric- or imperial-first. */
  unitSystem?: string
  initialBarcode?: string
  /** Tags the workshop's parts already carry, suggested in the tag field. */
  tagSuggestions?: string[]
  onViewImages?: (urls: string[], startIndex: number) => void
  part?: {
    id: string
    partNumber: string | null
    barcode: string | null
    name: string
    description: string | null
    category: string | null
    quantity: number
    minQuantity: number
    /**
     * Whether jobs count this part down. A part opened without it keeps what
     * is stored: the switch is then not sent on Save.
     */
    trackStock?: boolean
    unit: string | null
    unitCost: number
    sellPrice: number
    supplier: string | null
    supplierPhone: string | null
    supplierEmail: string | null
    supplierUrl: string | null
    imageUrl: string | null
    gallery: {
      id?: string
      url: string
      fileName?: string | null
      description?: string | null
      sortOrder: number
    }[]
    location: string | null
    /** Required: a part opened without its tags would lose them on Save. */
    tags: string[]
  }
}

export function InventoryPartForm({
  open,
  onOpenChange,
  part,
  defaultUnit,
  unitSystem,
  initialBarcode,
  tagSuggestions = [],
  onViewImages,
}: InventoryPartFormProps) {
  const router = useRouter()
  const modal = useGlassModal()
  const t = useTranslations('inventory')
  const tNav = useTranslations('navigation')
  const format = useFormatter()
  const isMarine = useServiceType() === 'marine'
  const categoryLabel = usePartCategoryLabel()
  const options = usePartFormOptions(open)
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [supplier, setSupplier] = useState(part?.supplier ?? '')
  const [location, setLocation] = useState(part?.location ?? '')
  const [category, setCategory] = useState(part?.category ?? '')
  const [unit, setUnit] = useState(part ? (part.unit ?? '') : (defaultUnit ?? ''))
  const [trackStock, setTrackStock] = useState(part?.trackStock ?? true)
  const [tags, setTags] = useState<string[]>(part?.tags ?? [])
  // A price somebody typed, or a part that has one already, is left alone.
  const sellPriceManualRef = useRef(false)
  // A sell price that appears by itself needs to say where it came from. Only
  // while it still follows the cost: a part that already has a price keeps it.
  const markupPercent = markupPercentForPart(options.markups, { supplier, category }) ?? 0
  const autoFillMarkupPercent = part?.sellPrice && part.sellPrice > 0 ? 0 : markupPercent
  const [gallery, setGallery] = useState<
    {
      id?: string
      url: string
      fileName?: string | null
      description?: string | null
      sortOrder: number
    }[]
  >(() => {
    if (part?.gallery && part.gallery.length > 0) return part.gallery
    if (part?.imageUrl) return [{ url: part.imageUrl, sortOrder: 0 }]
    return []
  })
  const [dragOver, setDragOver] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  // A phone opens its camera app from the capture input; a desk browser would
  // only show the file picker, so it gets the page's own camera instead.
  const nativeCamera = useNativeCamera()
  const [cameraOpen, setCameraOpen] = useState(false)
  const uploadedUrlsRef = useRef<string[]>([])

  useEffect(() => {
    if (open) {
      uploadedUrlsRef.current = []
      setSupplier(part?.supplier ?? '')
      setLocation(part?.location ?? '')
      setCategory(part?.category ?? '')
      setUnit(part ? (part.unit ?? '') : (defaultUnit ?? ''))
      setTrackStock(part?.trackStock ?? true)
      setTags(part?.tags ?? [])
      sellPriceManualRef.current = !!(part?.sellPrice && part.sellPrice > 0)
      if (part?.gallery && part.gallery.length > 0) {
        setGallery(part.gallery)
      } else if (part?.imageUrl) {
        setGallery([{ url: part.imageUrl, sortOrder: 0 }])
      } else {
        setGallery([])
      }
    }
  }, [open])

  // The sell price follows the cost at the markup of the supplier and category
  // picked, until a price is typed. A saved part waits for its cost or one of
  // the two to change: opening it must not price it.
  const pricedAt = useRef<number | null>(null)
  const fillSellPrice = () => {
    if (sellPriceManualRef.current) return
    const cost = formRef.current?.elements.namedItem('unitCost') as HTMLInputElement | null
    const price = formRef.current?.elements.namedItem('sellPrice') as HTMLInputElement | null
    if (cost && price) price.value = String(priceWithMarkup(Number(cost.value) || 0, markupPercent))
  }
  useEffect(() => {
    if (!open || !options.loaded) {
      pricedAt.current = null
      return
    }
    const first = pricedAt.current === null
    if (pricedAt.current === markupPercent) return
    pricedAt.current = markupPercent
    if (!first || !part) fillSellPrice()
  }, [open, options.loaded, markupPercent])

  const uploadFile = useCallback(async (file: File) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
    if (!allowedTypes.includes(file.type)) {
      toast.error(t('form.imageTypeError'))
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t('form.imageSizeError'))
      return
    }

    setUploading(true)
    const toastId = toast.loading(t('form.imageUploading'))
    try {
      const compressed = await compressImage(file)
      const formData = new FormData()
      formData.append('file', compressed)
      const res = await fetch('/api/protected/upload/inventory', {
        method: 'POST',
        body: formData,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error || t('form.imageUploadFailed'), { id: toastId })
        return
      }
      const { url } = await res.json()
      uploadedUrlsRef.current.push(url)
      setGallery((prev) => [...prev, { url, sortOrder: prev.length }])
      toast.success(t('form.imageUploaded'), { id: toastId })
    } catch {
      toast.error(t('form.imageUploadFailed'), { id: toastId })
    } finally {
      setUploading(false)
    }
  }, [])

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files
      if (files) {
        for (const file of Array.from(files)) {
          uploadFile(file)
        }
      }
      e.target.value = ''
    },
    [uploadFile]
  )

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragOver(false)
      const file = e.dataTransfer.files?.[0]
      if (file) uploadFile(file)
    },
    [uploadFile]
  )

  const aiSurface = useAiSurface(open && gallery.length > 0)
  const handleAiAnalyze = useCallback(async () => {
    if (gallery.length === 0) return
    const form = formRef.current
    setAnalyzing(true)
    const toastId = toast.loading(t('form.aiAnalyzing'))
    try {
      // Convert images to JPEG base64 on client (AI APIs require supported formats)
      const dataUris = await Promise.all(
        gallery.map(
          (g) =>
            new Promise<string>((resolve) => {
              const img = new window.Image()
              img.crossOrigin = 'anonymous'
              img.onload = () => {
                const maxEdge = 1024
                let { naturalWidth: w, naturalHeight: h } = img
                if (w > maxEdge || h > maxEdge) {
                  const scale = maxEdge / Math.max(w, h)
                  w = Math.round(w * scale)
                  h = Math.round(h * scale)
                }
                const canvas = document.createElement('canvas')
                canvas.width = w
                canvas.height = h
                const ctx = canvas.getContext('2d')
                if (!ctx) {
                  resolve(g.url)
                  return
                }
                ctx.drawImage(img, 0, 0, w, h)
                resolve(canvas.toDataURL('image/jpeg', 0.7))
              }
              img.onerror = () => resolve(g.url)
              img.src = g.url
            })
        )
      )
      const result = await aiAnalyzePartImage(dataUris, aiSurface.included)
      if (handleGated(result)) {
        toast.dismiss(toastId)
        return
      }
      if (!result.success || !result.data) {
        toast.error(result.error || t('form.aiAnalyzeFailed'), { id: toastId })
        return
      }
      const data = result.data
      // Closed, or opened on another part, while the photos were being read.
      if (!form || formRef.current !== form) {
        toast.dismiss(toastId)
        return
      }

      const setIfEmpty = (name: string, value: string | undefined) => {
        if (!value) return
        const input = form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | null
        if (input && !input.value) {
          input.value = value
        }
      }

      setIfEmpty('name', data.name)
      setIfEmpty('partNumber', data.partNumber)
      setIfEmpty('barcode', data.barcode)
      if (data.category && !category) setCategory(data.category)
      setIfEmpty('description', data.description)
      const read = data.supplier?.trim()
      if (read && !supplier) {
        // The list's own spelling, or a new name from somebody who may add one.
        const known = options.suppliers.find((name) => name.toLowerCase() === read.toLowerCase())
        if (known || options.canAddSupplier) setSupplier(known ?? read)
      }
      if (data.unit && !unit) setUnit(data.unit)
      toast.success(t('form.aiAnalyzeSuccess'), { id: toastId })
    } catch {
      toast.error(t('form.aiAnalyzeFailed'), { id: toastId })
    } finally {
      setAnalyzing(false)
    }
  }, [gallery, t, aiSurface.included, category, unit, supplier, options])

  // Switching tracking off on a part that has a count: Save takes it to zero.
  const willEmptyStock = Boolean(part?.trackStock) && !trackStock && part?.quantity !== 0

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    const formData = new FormData(e.currentTarget)
    // Text still in the tag box (saved with the keyboard shortcut, say) is a
    // tag too. A part that reached the form without its tags keeps the stored
    // ones rather than being saved with none.
    const typedTags = splitTagInput(String(formData.get('tagDraft') ?? ''))
    const knowsTags = !part || Array.isArray(part.tags)
    const knowsTrackStock = !part || typeof part.trackStock === 'boolean'
    // The box keeps a tag that is too long, with a note under it; saving it
    // would only come back refused, so it is shortened first.
    if (typedTags.some((tag) => tag.length > MAX_TAG_LENGTH)) {
      modal.open('error', t('errors.error'), t('form.tagTooLong', { max: MAX_TAG_LENGTH }))
      return
    }

    setLoading(true)
    // An emptied field reaches the update action as '' so it can be cleared.
    const optional = (value: FormDataEntryValue | string | null) =>
      clearableInput(value, Boolean(part))
    const quantityInput = e.currentTarget.elements.namedItem('quantity') as HTMLInputElement | null
    const typedQuantity = Number(quantityInput?.value) || 0
    // A saved part's count is sent only when it was typed over: jobs may have
    // used some since the form opened, and saving a new price must not put
    // the old count back. Tracking just switched on starts from the number on
    // the form.
    const quantityUntouched =
      part && part.trackStock !== false && typedQuantity === Number(quantityInput?.defaultValue)
    const data = {
      name: formData.get('name') as string,
      partNumber: optional(formData.get('partNumber')),
      barcode: optional(formData.get('barcode')),
      description: optional(formData.get('description')),
      category: optional(category),
      // The stock fields are not on the form while tracking is off. The
      // reorder point is sent back as stored, for the day tracking comes
      // back.
      quantity: !trackStock ? 0 : quantityUntouched ? undefined : typedQuantity,
      minQuantity: trackStock ? Number(formData.get('minQuantity')) || 0 : (part?.minQuantity ?? 0),
      trackStock: knowsTrackStock ? trackStock : undefined,
      unit: unit.trim(),
      unitCost: Number(formData.get('unitCost')) || 0,
      sellPrice: Number(formData.get('sellPrice')) || 0,
      supplier: optional(supplier),
      gallery: gallery.map((g, i) => ({
        id: g.id,
        url: g.url,
        fileName: g.fileName || undefined,
        description: g.description || undefined,
        sortOrder: i,
      })),
      location: optional(location),
      tags: knowsTags ? normalizePartTags([...tags, ...typedTags]) : undefined,
    }

    const result = part
      ? await updateInventoryPart({ ...data, id: part.id })
      : await createInventoryPart(data)

    if (result.success) {
      uploadedUrlsRef.current = []
      onOpenChange(false)
      router.refresh()
    } else {
      modal.open('error', t('errors.error'), result.error || t('errors.saveFailed'))
    }

    setLoading(false)
  }

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      // Clean up all images uploaded during this session (they won't be saved)
      if (uploadedUrlsRef.current.length > 0) {
        deleteOrphanedUploads(uploadedUrlsRef.current).catch(() => {
          // Tidying up after the form, which nobody asked for: on a dropped
          // connection the files stay for the nightly orphan sweep, and the
          // lost-connection notice is not raised for it.
        })
      }
      uploadedUrlsRef.current = []
    }
    onOpenChange(isOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] sm:max-w-3xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pr-6">
            <DialogTitle>{part ? t('form.editPart') : t('form.addNewPart')}</DialogTitle>
            {/* Only meaningful for a saved part — a new one has no history yet.
                Opens on top of this dialog rather than replacing it, so
                in-progress edits and uploads are not discarded. */}
            {part && (
              <Button type="button" variant="outline" size="sm" asChild>
                <Link href={`/inventory/${part.id}`}>
                  <History className="mr-2 h-4 w-4" />
                  {t('actions.details')}
                </Link>
              </Button>
            )}
          </div>
          <DialogDescription className="sr-only">
            {part ? t('form.editPart') : t('form.addNewPart')}
          </DialogDescription>
        </DialogHeader>

        <form ref={formRef} onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 sm:gap-4">
              <div className="space-y-2">
                <Label htmlFor="supplier">{t('form.supplier')}</Label>
                <CatalogSelect
                  id="supplier"
                  value={supplier}
                  onChange={setSupplier}
                  names={options.suppliers}
                  placeholder={t('form.supplierSelect')}
                  noneLabel={t('form.supplierNone')}
                  emptyText={t('form.supplierEmpty')}
                  canCreate={options.canAddSupplier}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="category">{t('form.category')}</Label>
                <CatalogSelect
                  id="category"
                  value={category}
                  onChange={setCategory}
                  names={options.categories}
                  labelOf={categoryLabel}
                  placeholder={t('form.categoryPlaceholder')}
                  noneLabel={t('form.categoryNoneOption')}
                  emptyText={t('form.categoryNone')}
                  canCreate
                />
              </div>
            </div>

            {/* Image + fields: stacked on mobile, side-by-side on sm+ */}
            <div className="flex flex-col gap-4 sm:flex-row sm:gap-5">
              {/* Image area */}
              <div className={`flex-shrink-0 ${gallery.length > 0 ? 'sm:w-52' : 'sm:w-44'}`}>
                <Label className="mb-2 block">{t('form.image')}</Label>
                {gallery.length > 0 ? (
                  <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-2">
                    {gallery.map((g, i) => (
                      <div
                        key={g.url}
                        className="relative aspect-square overflow-hidden rounded-lg border bg-muted cursor-pointer"
                        {...interactiveRow(() => {
                          onOpenChange(false)
                          onViewImages?.(
                            gallery.map((img) => img.url),
                            i
                          )
                        })}
                      >
                        <img
                          src={g.url}
                          alt={`Part ${i + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setGallery((prev) => prev.filter((_, j) => j !== i))
                          }}
                          className="absolute right-0.5 top-0.5 rounded-full bg-background/80 p-0.5 text-muted-foreground hover:text-foreground"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    {/* Add more */}
                    <div
                      className={`flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed bg-muted transition-colors ${
                        dragOver ? 'border-primary bg-primary/5' : 'border-muted-foreground/25'
                      }`}
                      onDragOver={(e) => {
                        e.preventDefault()
                        setDragOver(true)
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={handleDrop}
                      {...interactiveRow(() => fileInputRef.current?.click())}
                    >
                      {uploading ? (
                        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                      ) : (
                        <Plus className="h-6 w-6 text-muted-foreground" />
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    className={`flex h-36 w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed bg-muted transition-colors sm:h-44 ${
                      dragOver ? 'border-primary bg-primary/5' : 'border-muted-foreground/25'
                    }`}
                    onDragOver={(e) => {
                      e.preventDefault()
                      setDragOver(true)
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                    {...interactiveRow(() => fileInputRef.current?.click())}
                  >
                    {uploading ? (
                      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                    ) : (
                      <>
                        <ImageIcon className="h-8 w-8 text-muted-foreground" />
                        <span className="mt-2 px-2 text-center text-xs text-muted-foreground">
                          {t('form.dropOrClick')}
                        </span>
                      </>
                    )}
                  </div>
                )}
                {/* Hidden file inputs */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  multiple
                  className="hidden"
                  onChange={handleFileChange}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/jpeg,image/png"
                  capture="environment"
                  className="hidden"
                  onChange={handleFileChange}
                />
                {/* Side by side while both fit the photo column, one under the
                    other when the words are longer than it. */}
                <div className="mt-2 flex flex-wrap gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1 text-xs"
                    onClick={() =>
                      nativeCamera ? cameraInputRef.current?.click() : setCameraOpen(true)
                    }
                    disabled={uploading}
                  >
                    <Camera className="mr-1 h-3 w-3" />
                    {t('form.camera')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1 text-xs"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                  >
                    <Upload className="mr-1 h-3 w-3" />
                    {t('form.upload')}
                  </Button>
                </div>
                <CameraPhotoDialog
                  open={cameraOpen}
                  onOpenChange={setCameraOpen}
                  onCaptured={(file) => void uploadFile(file)}
                  onUploadInstead={() => fileInputRef.current?.click()}
                />
                {gallery.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-1 w-full text-xs"
                    onClick={handleAiAnalyze}
                    disabled={analyzing || !aiSurface.ready}
                  >
                    {analyzing ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    ) : (
                      <Sparkles className="mr-1 h-3 w-3" />
                    )}
                    {t('form.aiAnalyze')}
                  </Button>
                )}
                {gallery.length > 0 && (
                  <IncludedAiNotice use="partPhoto" className="mt-1.5 leading-snug" />
                )}
              </div>

              {/* Fields. The rows count their columns from the width this
                  column really has (a container), not the window's: beside
                  the photo it is far narrower than the dialog. */}
              <div className="@container min-w-0 flex-1 space-y-4">
                <div className="grid grid-cols-1 items-end gap-3 @md:grid-cols-2 sm:gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="partNumber">{t('form.partNumber')}</Label>
                    <Input
                      id="partNumber"
                      name="partNumber"
                      placeholder={t('form.partNumberPlaceholder')}
                      defaultValue={part?.partNumber ?? ''}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="barcode">{t('form.barcode')}</Label>
                    <Input
                      id="barcode"
                      name="barcode"
                      placeholder={t('form.barcodePlaceholder')}
                      defaultValue={part?.barcode ?? initialBarcode ?? ''}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 items-end gap-3 @md:grid-cols-2 sm:gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">{t('form.nameLabel')}</Label>
                    <Input
                      id="name"
                      name="name"
                      placeholder={t('form.namePlaceholder')}
                      defaultValue={part?.name}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="location">{t('form.location')}</Label>
                    <CatalogSelect
                      id="location"
                      value={location}
                      onChange={setLocation}
                      names={options.locations}
                      placeholder={t('form.locationSelect')}
                      noneLabel={t('form.locationNone')}
                      emptyText={t('form.locationEmpty')}
                      canCreate={options.canAddLocation}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="part-tags">{t('form.tags')}</Label>
                  <TagInput
                    id="part-tags"
                    name="tagDraft"
                    value={tags}
                    onChange={setTags}
                    suggestions={tagSuggestions}
                    placeholder={t('form.tagsPlaceholder')}
                    maxTags={MAX_PART_TAGS}
                    maxLength={MAX_TAG_LENGTH}
                    tooLongMessage={t('form.tagTooLong', { max: MAX_TAG_LENGTH })}
                    removeLabel={(tag) => t('form.removeTag', { tag })}
                  />
                  <p className="text-xs text-muted-foreground">
                    {isMarine ? t('form.tagsHintMarine') : t('form.tagsHint')}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
                  <div className="space-y-0.5">
                    <Label htmlFor="trackStock">{t('form.trackStock')}</Label>
                    <p className="text-xs text-muted-foreground">
                      {willEmptyStock ? t('form.trackStockOffNote') : t('form.trackStockHint')}
                    </p>
                  </div>
                  <Switch id="trackStock" checked={trackStock} onCheckedChange={setTrackStock} />
                </div>

                <div className="grid grid-cols-1 items-end gap-3 @[16rem]:grid-cols-2 @md:grid-cols-3 sm:gap-4">
                  {trackStock && (
                    <div className="space-y-2">
                      <Label htmlFor="quantity">{t('form.quantity')}</Label>
                      <Input
                        id="quantity"
                        name="quantity"
                        type="number"
                        min={Math.min(0, part?.quantity ?? 0)}
                        step="any"
                        defaultValue={part ? (part.trackStock === false ? 0 : part.quantity) : 1}
                      />
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="unit">{t('form.unit')}</Label>
                    <UnitCombobox
                      id="unit"
                      value={unit}
                      onChange={setUnit}
                      unitSystem={unitSystem}
                    />
                  </div>
                  {trackStock && (
                    <div className="space-y-2">
                      <Label htmlFor="minQuantity">{t('form.minQty')}</Label>
                      <Input
                        id="minQuantity"
                        name="minQuantity"
                        type="number"
                        min="0"
                        step="any"
                        defaultValue={part?.minQuantity ?? 0}
                      />
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="unitCost">{t('form.unitCost')}</Label>
                    <Input
                      id="unitCost"
                      name="unitCost"
                      type="number"
                      min="0"
                      step="0.01"
                      defaultValue={part?.unitCost ?? 0}
                      onChange={fillSellPrice}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="sellPrice">{t('form.sellPrice')}</Label>
                    <Input
                      id="sellPrice"
                      name="sellPrice"
                      type="number"
                      min="0"
                      step="0.01"
                      defaultValue={part?.sellPrice ?? 0}
                      onChange={() => {
                        sellPriceManualRef.current = true
                      }}
                    />
                  </div>
                </div>
                {autoFillMarkupPercent > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {t('form.sellPriceMarkupHint', {
                      sellPrice: t('form.sellPrice'),
                      unitCost: t('form.unitCost'),
                      applyMarkup: t('applyMarkup'),
                      inventory: tNav('sidebar.inventory'),
                      percent: format.number(autoFillMarkupPercent, { maximumFractionDigits: 2 }),
                    })}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">{t('form.description')}</Label>
              <Textarea
                id="description"
                name="description"
                placeholder={t('form.descriptionPlaceholder')}
                rows={3}
                defaultValue={part?.description ?? ''}
              />
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              {t('form.cancel')}
            </Button>
            <Button data-save-shortcut type="submit" disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {part ? t('form.saveChanges') : t('form.addPart')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
