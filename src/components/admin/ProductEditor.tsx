/**
 * MIRIZ v8 · Fase B — Formulario de producto del Portal administrativo.
 *
 * Es un formulario "controlado": el borrador vive en AdminPreview, así que si el acceso
 * de 30 minutos vence mientras se edita, los cambios sin guardar NO se pierden.
 * Las medidas por talla se editan en la pestaña «Medidas de prendas».
 */
import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ImageOff, Plus, Save, Trash2, Undo2, X } from 'lucide-react';
import type { ClothingSize, MainCategory, Product, ProductVariant, SubCategory } from '../../types/index';
import { ALL_SIZES, CATEGORIES, LIMITS, SUBCATEGORIES_BY_CATEGORY } from '../../services/catalogService';
import { DEMO_PRODUCT_TEMPLATES } from '../../data/demoCatalog'; // MIRIZ catálogo etapa 1

const STATUS_LABEL: Record<Product['status'], string> = {
  activo: 'Activo',
  sin_stock: 'Sin stock',
  borrador: 'Borrador (oculto)'
};
const STATUS_HELP: Record<Product['status'], string> = {
  activo: 'Visible en la tienda y disponible para comprar.',
  sin_stock: 'Visible en la tienda, marcado como agotado.',
  borrador: 'Oculto en la tienda. Así se retira un producto (no existe borrado definitivo).'
};

export const StatusBadge: React.FC<{ status: Product['status'] }> = ({ status }) => (
  <span
    className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded ${
      status === 'activo'
        ? 'bg-emerald-50 text-emerald-700'
        : status === 'sin_stock'
          ? 'bg-amber-50 text-amber-800'
          : 'bg-gray-100 text-gray-600'
    }`}
  >
    {STATUS_LABEL[status]}
  </span>
);

const strip = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, ' ').trim();
const skuBase = (name: string) =>
  strip(name).toUpperCase().split(/\s+/).filter(Boolean).slice(0, 2).join('-') || 'PROD';
const colorCode = (name: string) => (strip(name).toUpperCase().split(/\s+/)[0] || 'COL').slice(0, 4);

/** Variante nueva para una combinación color × talla. */
const newVariant = (p: Product, color: { name: string; hex: string }, size: ClothingSize): ProductVariant => {
  const num = (/(\d+)$/.exec(p.id)?.[1] || '000').padStart(3, '0');
  const used = p.variants
    .map((v) => Number(/-(\d+)$/.exec(v.id)?.[1] || 0))
    .reduce((a, b) => Math.max(a, b), 0);
  return {
    id: `v-${num}-${used + 1}`,
    productId: p.id,
    colorName: color.name,
    colorHex: color.hex,
    size,
    price: p.basePrice > 0 ? p.basePrice : 0,
    stock: 0,
    sku: `${skuBase(p.name)}-${colorCode(color.name)}-${size === 'Única' ? 'U' : size}`
  };
};

export const emptyProduct = (id: string): Product => ({
  id,
  name: '',
  category: 'Prendas',
  subcategory: 'Polos',
  description: '',
  mainFabric: '',
  decorativeMaterials: [],
  basePrice: 0,
  images: [],
  colors: [],
  sizes: [],
  variants: [],
  status: 'borrador', // los productos nuevos empiezan ocultos
  isFeatured: false,
  createdAt: ''
});

const label = 'block text-[11px] font-semibold uppercase tracking-wider text-[#102B50] mb-1';
const input =
  'w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-[#FAF8F5] text-[#102B50] focus:outline-none focus:border-[#102B50]/40';
const card = 'bg-white rounded-2xl border border-[#E9E9EC] p-5 shadow-xs space-y-4';

const numberOr = (raw: string, fallback: number) => {
  if (raw.trim() === '') return fallback;
  const n = Number(raw.replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
};

interface Props {
  value: Product;
  isNew: boolean;
  dirty: boolean;
  saving: boolean;
  errors: string[];
  notice?: string | null;
  onChange: (p: Product) => void;
  onSave: () => void;
  onDiscard: () => void;
}

export const ProductEditor: React.FC<Props> = ({ value: p, isNew, dirty, saving, errors, notice, onChange, onSave, onDiscard }) => {
  const [newImage, setNewImage] = useState('');
  // v8.4: texto del precio base. Solo se reemplaza si el número cambió desde fuera
  // (otro producto, «Descartar cambios»), no mientras se escribe un decimal.
  const [priceText, setPriceText] = useState(p.basePrice ? String(p.basePrice) : '');
  useEffect(() => {
    if (numberOr(priceText, 0) !== p.basePrice) setPriceText(p.basePrice ? String(p.basePrice) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id, p.basePrice]);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const set = (patch: Partial<Product>) => onChange({ ...p, ...patch });

  // MIRIZ catálogo etapa 1 (E1.1): ficha de demostración preparada para este ID, al crear o al EDITAR.
  // Se conserva el ID y la fecha de creación; los demás campos que la plantilla no trae (por ejemplo,
  // medidas o asset3D) quedan como están. Al editar, los ID de variante NUEVOS continúan la numeración
  // existente, para no reutilizar el ID de una variante anterior (carritos o favoritos podrían apuntar a él).
  const demoTemplate = DEMO_PRODUCT_TEMPLATES[p.id];
  const [confirmTemplate, setConfirmTemplate] = useState(false);
  useEffect(() => setConfirmTemplate(false), [p.id]);
  const applyDemoTemplate = () => {
    if (!demoTemplate) return;
    const lastUsed = p.variants
      .map((v) => Number(/-(\d+)$/.exec(v.id)?.[1] || 0))
      .reduce((a, b) => Math.max(a, b), 0);
    const num = (/(\d+)$/.exec(p.id)?.[1] || '000').padStart(3, '0');
    onChange({
      ...p,
      ...demoTemplate,
      id: p.id,
      createdAt: p.createdAt,
      colorImages: undefined,
      variants: demoTemplate.variants.map((v, k) => ({ ...v, id: isNew ? v.id : `v-${num}-${lastUsed + k + 1}`, productId: p.id }))
    });
    setConfirmTemplate(false);
  };

  // ----- fotos por color -----
  const findColorPhotoKey = (colorName: string, map: Record<string, string[]> | undefined = p.colorImages) => {
    if (!map) return undefined;
    const normName = colorName.trim().toLowerCase();
    return Object.keys(map).find((k) => k.trim().toLowerCase() === normName);
  };
  const getColorPhotos = (colorName: string): string[] => {
    const key = findColorPhotoKey(colorName);
    return key && p.colorImages ? p.colorImages[key] || [] : [];
  };
  const setColorPhotos = (colorName: string, urls: string[], cleanEmpty = false) => {
    const trimmedName = colorName.trim();
    if (!trimmedName) return;
    const nextMap: Record<string, string[]> = { ...(p.colorImages || {}) };
    const existingKey = findColorPhotoKey(colorName, nextMap);
    if (existingKey && existingKey !== trimmedName) delete nextMap[existingKey];
    const processed = cleanEmpty ? urls.map((u) => u.trim()).filter(Boolean) : urls;
    if (cleanEmpty && processed.length === 0) {
      delete nextMap[trimmedName];
    } else {
      nextMap[trimmedName] = processed;
    }
    set({ colorImages: Object.keys(nextMap).length > 0 ? nextMap : undefined });
  };

  // ----- colores (renombrar o cambiar el código actualiza sus variantes y fotos por color) -----
  const setColor = (i: number, patch: Partial<{ name: string; hex: string }>) => {
    const old = p.colors[i];
    const next = { ...old, ...patch };
    let nextColorImages = p.colorImages;
    if (patch.name !== undefined && old.name !== next.name && p.colorImages) {
      const oldKey = findColorPhotoKey(old.name, p.colorImages);
      if (oldKey) {
        const cloned = { ...p.colorImages };
        const urls = cloned[oldKey];
        delete cloned[oldKey];
        if (next.name.trim()) cloned[next.name.trim()] = urls;
        nextColorImages = Object.keys(cloned).length > 0 ? cloned : undefined;
      }
    }
    onChange({
      ...p,
      colors: p.colors.map((c, k) => (k === i ? next : c)),
      colorImages: nextColorImages,
      variants: p.variants.map((v) => (v.colorName === old.name ? { ...v, colorName: next.name, colorHex: next.hex } : v))
    });
  };
  const removeColor = (i: number) => {
    const old = p.colors[i];
    let nextColorImages = p.colorImages;
    if (p.colorImages) {
      const oldKey = findColorPhotoKey(old.name, p.colorImages);
      if (oldKey) {
        const cloned = { ...p.colorImages };
        delete cloned[oldKey];
        nextColorImages = Object.keys(cloned).length > 0 ? cloned : undefined;
      }
    }
    onChange({
      ...p,
      colors: p.colors.filter((_, k) => k !== i),
      colorImages: nextColorImages,
      variants: p.variants.filter((v) => v.colorName !== old.name)
    });
  };
  const addColor = () => {
    const name = `Color ${p.colors.length + 1}`;
    set({ colors: [...p.colors, { name, hex: '#102B50' }] });
  };

  // ----- tallas -----
  const toggleSize = (s: ClothingSize) => {
    if (p.sizes.includes(s)) {
      onChange({ ...p, sizes: p.sizes.filter((x) => x !== s), variants: p.variants.filter((v) => v.size !== s) });
    } else {
      onChange({ ...p, sizes: ALL_SIZES.filter((x) => x === s || p.sizes.includes(x)) });
    }
  };

  // ----- variantes -----
  const findVariant = (colorName: string, size: ClothingSize) => p.variants.find((v) => v.colorName === colorName && v.size === size);
  const setVariant = (id: string, patch: Partial<ProductVariant>) =>
    set({ variants: p.variants.map((v) => (v.id === id ? { ...v, ...patch } : v)) });
  const enableVariant = (color: { name: string; hex: string }, size: ClothingSize) =>
    set({ variants: [...p.variants, newVariant(p, color, size)] });
  const removeVariant = (id: string) => set({ variants: p.variants.filter((v) => v.id !== id) });
  const enableAll = () => {
    let next = { ...p };
    p.colors.forEach((c) =>
      p.sizes.forEach((s) => {
        if (!next.variants.some((v) => v.colorName === c.name && v.size === s)) {
          next = { ...next, variants: [...next.variants, newVariant(next, c, s)] };
        }
      })
    );
    onChange(next);
  };
  const applyBasePrice = () => set({ variants: p.variants.map((v) => ({ ...v, price: p.basePrice })) });

  // ----- fotos -----
  const moveImage = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= p.images.length) return;
    const imgs = [...p.images];
    [imgs[i], imgs[j]] = [imgs[j], imgs[i]];
    set({ images: imgs });
  };
  const addImage = () => {
    const url = newImage.trim();
    if (!url) return;
    set({ images: [...p.images, url] });
    setNewImage('');
  };

  const totalStock = p.variants.reduce((acc, v) => acc + (Number.isFinite(v.stock) ? v.stock : 0), 0);

  return (
    <div className="space-y-5" data-testid="product-editor">
      {/* Cabecera y acciones */}
      <div className={card + ' !space-y-3'}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] uppercase font-semibold tracking-wider text-gray-400">
              {isNew ? 'Nuevo producto' : 'Editar producto'} · <span className="font-mono">{p.id}</span>
            </span>
            <h2 className="font-editorial text-2xl font-semibold text-[#102B50] truncate">{p.name || 'Sin nombre'}</h2>
            <div className="mt-1 flex items-center gap-2">
              <StatusBadge status={p.status} />
              {dirty && <span className="text-[11px] text-amber-700 font-medium">Cambios sin guardar</span>}
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onDiscard}
              disabled={saving}
              className="px-3 py-2 rounded-lg text-xs font-semibold border border-gray-200 text-[#102B50] hover:bg-gray-50 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Undo2 className="w-3.5 h-3.5" /> {isNew ? 'Cancelar' : 'Descartar cambios'}
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={saving || (!dirty && !isNew)}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#102B50] text-white hover:bg-[#1D4375] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" /> {saving ? 'Guardando…' : isNew ? 'Crear producto' : 'Guardar cambios'}
            </button>
          </div>
        </div>
        {/* MIRIZ catálogo etapa 1: ficha de demostración preparada para este ID (al crear o al editar) */}
        {demoTemplate && (
          <div data-testid="pe-demo-template" className="text-xs text-[#102B50] bg-[#F5F1EA] border border-[#E9E2D6] rounded-lg px-3 py-2 space-y-2">
            {!confirmTemplate ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Hay una ficha de demostración preparada para <span className="font-mono">{p.id}</span>: «{demoTemplate.name}» (datos simulados, queda en Borrador).
                </span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmTemplate(true)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#102B50] text-white hover:bg-[#1D4375] cursor-pointer disabled:opacity-50"
                >
                  Cargar ficha de demostración
                </button>
              </div>
            ) : (
              <div className="space-y-2" role="alertdialog" aria-label="Confirmar ficha de demostración">
                <p className="font-semibold">¿Sustituir los datos de este formulario por la ficha de demostración?</p>
                <p>
                  Se reemplazan nombre, categoría, descripción, tejido, precio, fotos, colores, tallas, variantes ({demoTemplate.variants.length}) y estado (Borrador).
                  {' '}Se conservan el ID <span className="font-mono">{p.id}</span> y la fecha de creación.
                  {!isNew && p.variants.length > 0 && <> Las {p.variants.length} variante(s) actuales se quitan; sus ID no se reutilizan.</>}
                  {' '}Nada se guarda hasta que pulses «{isNew ? 'Crear producto' : 'Guardar cambios'}»; «{isNew ? 'Cancelar' : 'Descartar cambios'}» lo deshace.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={applyDemoTemplate}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#102B50] text-white hover:bg-[#1D4375] cursor-pointer"
                  >
                    Sí, sustituir
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmTemplate(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 text-[#102B50] hover:bg-gray-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        {notice && <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{notice}</p>}
        {errors.length > 0 && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 space-y-0.5" role="alert">
            <p className="font-semibold">No se guardó. Revisa:</p>
            <ul className="list-disc pl-4">
              {errors.slice(0, 12).map((e) => (
                <li key={e}>{e}</li>
              ))}
              {errors.length > 12 && <li>…y {errors.length - 12} más.</li>}
            </ul>
          </div>
        )}
      </div>

      {/* Datos generales */}
      <div className={card}>
        <h3 className="font-editorial text-lg font-semibold text-[#102B50]">Datos generales</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className={label} htmlFor="pe-name">Nombre</label>
            <input id="pe-name" className={input} value={p.name} maxLength={LIMITS.name} onChange={(e) => set({ name: e.target.value })} />
          </div>
          <div>
            <label className={label} htmlFor="pe-cat">Categoría</label>
            <select
              id="pe-cat"
              className={input}
              value={p.category}
              onChange={(e) => {
                const category = e.target.value as MainCategory;
                set({ category, subcategory: SUBCATEGORIES_BY_CATEGORY[category][0] });
              }}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="pe-sub">Subcategoría</label>
            <select id="pe-sub" className={input} value={p.subcategory} onChange={(e) => set({ subcategory: e.target.value as SubCategory })}>
              {SUBCATEGORIES_BY_CATEGORY[p.category].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className={label} htmlFor="pe-desc">Descripción</label>
            <textarea id="pe-desc" rows={3} className={input} value={p.description} onChange={(e) => set({ description: e.target.value })} />
          </div>
          <div>
            <label className={label} htmlFor="pe-fabric">Tejido principal</label>
            <input id="pe-fabric" className={input} value={p.mainFabric} onChange={(e) => set({ mainFabric: e.target.value })} />
          </div>
          <div>
            <label className={label} htmlFor="pe-mat">Materiales decorativos</label>
            <input
              id="pe-mat"
              className={input}
              placeholder="Separados por comas"
              value={p.decorativeMaterials.join(', ')}
              onChange={(e) => set({ decorativeMaterials: e.target.value.split(',').map((m) => m.trimStart()) })}
            />
          </div>
          <div>
            <label className={label} htmlFor="pe-price">Precio base (S/)</label>
            <input
              id="pe-price"
              className={input}
              inputMode="decimal"
              value={priceText}
              placeholder="0.00"
              onChange={(e) => {
                // v8.4: se guarda el TEXTO tal como se escribe ("64." o "64,9") para poder
                // escribir decimales; el número se calcula aparte.
                const t = e.target.value.replace(/[^0-9.,]/g, '');
                setPriceText(t);
                set({ basePrice: numberOr(t, 0) });
              }}
            />
          </div>
          <div>
            <label className={label} htmlFor="pe-status">Estado</label>
            <select id="pe-status" className={input} value={p.status} onChange={(e) => set({ status: e.target.value as Product['status'] })}>
              {(Object.keys(STATUS_LABEL) as Product['status'][]).map((s) => (
                <option key={s} value={s}>{STATUS_LABEL[s]}</option>
              ))}
            </select>
            <p className="text-[11px] text-gray-500 mt-1">{STATUS_HELP[p.status]}</p>
            {p.status === 'activo' && p.variants.length > 0 && totalStock === 0 && (
              <p className="text-[11px] text-amber-700 mt-1">Todas las variantes tienen 0 existencias: considera «Sin stock».</p>
            )}
          </div>
          <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs text-[#102B50] cursor-pointer">
            <input type="checkbox" checked={Boolean(p.isFeatured)} onChange={(e) => set({ isFeatured: e.target.checked })} />
            Producto destacado
          </label>
        </div>
      </div>

      {/* Fotos */}
      <div className={card}>
        <div className="flex items-center justify-between">
          <h3 className="font-editorial text-lg font-semibold text-[#102B50]">Fotos</h3>
          <span className="text-[11px] text-gray-400">{p.images.length}/{LIMITS.images} · la primera es la portada</span>
        </div>
        <p className="text-[11px] text-gray-500">
          Pega la dirección pública de cada foto (por ejemplo, de su repositorio de GitHub). No se suben archivos a Firebase.
        </p>
        <div className="space-y-2">
          {p.images.map((url, i) => (
            <div key={`${url}-${i}`} className="flex items-center gap-3 p-2 rounded-lg border border-gray-100">
              {brokenImages[url] ? (
                <div className="w-12 h-12 rounded bg-red-50 text-red-500 flex items-center justify-center flex-shrink-0" title="No se pudo cargar">
                  <ImageOff className="w-4 h-4" />
                </div>
              ) : (
                <img
                  src={url}
                  alt=""
                  className="w-12 h-12 rounded object-cover flex-shrink-0 bg-gray-50"
                  referrerPolicy="no-referrer"
                  onError={() => setBrokenImages((b) => ({ ...b, [url]: true }))}
                />
              )}
              <input
                className={input + ' font-mono !text-xs'}
                value={url}
                onChange={(e) => set({ images: p.images.map((u, k) => (k === i ? e.target.value : u)) })}
                aria-label={`Foto ${i + 1}`}
              />
              <div className="flex gap-1 flex-shrink-0">
                <button type="button" onClick={() => moveImage(i, -1)} className="p-1.5 rounded hover:bg-gray-100 cursor-pointer" aria-label="Subir"><ArrowUp className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => moveImage(i, 1)} className="p-1.5 rounded hover:bg-gray-100 cursor-pointer" aria-label="Bajar"><ArrowDown className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => set({ images: p.images.filter((_, k) => k !== i) })} className="p-1.5 rounded hover:bg-red-50 text-red-600 cursor-pointer" aria-label="Quitar foto"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            className={input + ' font-mono !text-xs'}
            placeholder="https://raw.githubusercontent.com/…/foto.jpg"
            value={newImage}
            onChange={(e) => setNewImage(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addImage(); } }}
            aria-label="Nueva foto"
          />
          <button type="button" onClick={addImage} disabled={p.images.length >= LIMITS.images} className="px-3 py-2 rounded-lg text-xs font-semibold border border-gray-200 text-[#102B50] hover:bg-gray-50 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 flex-shrink-0">
            <Plus className="w-3.5 h-3.5" /> Agregar
          </button>
        </div>
      </div>

      {/* Colores y tallas */}
      <div className={card}>
        <h3 className="font-editorial text-lg font-semibold text-[#102B50]">Colores y tallas</h3>
        <div className="space-y-3">
          {p.colors.map((c, i) => {
            const colorPhotos = getColorPhotos(c.name);
            const cleanPreviews = colorPhotos.map((u) => u.trim()).filter(Boolean);
            return (
              <div key={i} className="p-3 rounded-xl border border-gray-200 bg-[#FAF8F5]/60 space-y-2.5">
                <div className="flex items-center gap-2">
                  <input type="color" value={/^#[0-9A-Fa-f]{6}$/.test(c.hex) ? c.hex : '#000000'} onChange={(e) => setColor(i, { hex: e.target.value.toUpperCase() })} className="w-9 h-9 rounded border border-gray-200 cursor-pointer flex-shrink-0" aria-label={`Color de ${c.name}`} />
                  <input className={input + ' !bg-white'} value={c.name} onChange={(e) => setColor(i, { name: e.target.value })} aria-label={`Nombre del color ${i + 1}`} />
                  <input className={input + ' !bg-white font-mono !w-28 flex-shrink-0'} value={c.hex} onChange={(e) => setColor(i, { hex: e.target.value })} aria-label={`Código del color ${i + 1}`} />
                  <button type="button" onClick={() => removeColor(i)} className="p-2 rounded hover:bg-red-50 text-red-600 cursor-pointer flex-shrink-0" aria-label={`Quitar ${c.name}`} title="Quita el color y sus variantes"><X className="w-4 h-4" /></button>
                </div>

                <div className="space-y-1.5 pl-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-medium text-[#102B50]/80" htmlFor={`pe-color-photos-${i}`}>
                      Fotos de «{c.name || `Color ${i + 1}`}» (opcional · una URL por línea)
                    </label>
                    <span className="text-[10px] text-gray-400">
                      {cleanPreviews.length}/{LIMITS.images}
                    </span>
                  </div>
                  <textarea
                    id={`pe-color-photos-${i}`}
                    rows={Math.min(4, Math.max(2, colorPhotos.length || 2))}
                    className={input + ' !bg-white font-mono !text-xs leading-relaxed'}
                    placeholder="https://raw.githubusercontent.com/.../color-frente.jpg&#10;Si se deja vacío, usa las fotos generales del producto."
                    value={colorPhotos.join('\n')}
                    onChange={(e) => setColorPhotos(c.name, e.target.value.split(/\r?\n/).map((line) => line.trimStart()))}
                    onBlur={(e) => setColorPhotos(c.name, e.target.value.split(/\r?\n/), true)}
                  />
                  {cleanPreviews.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-0.5">
                      {cleanPreviews.map((url, idx) => (
                        brokenImages[url] ? (
                          <div key={`${url}-${idx}`} className="w-10 h-10 rounded border border-red-200 bg-red-50 text-red-500 flex items-center justify-center" title="No se pudo cargar">
                            <ImageOff className="w-3.5 h-3.5" />
                          </div>
                        ) : (
                          <img
                            key={`${url}-${idx}`}
                            src={url}
                            alt={`${c.name} foto ${idx + 1}`}
                            className="w-10 h-10 rounded border border-gray-200 bg-white object-contain p-0.5"
                            referrerPolicy="no-referrer"
                            onError={() => setBrokenImages((b) => ({ ...b, [url]: true }))}
                          />
                        )
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <button type="button" onClick={addColor} disabled={p.colors.length >= LIMITS.colors} className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-dashed border-gray-300 text-[#102B50] hover:bg-gray-50 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50">
            <Plus className="w-3.5 h-3.5" /> Agregar color
          </button>
        </div>
        <div>
          <span className={label}>Tallas</span>
          <div className="flex flex-wrap gap-2">
            {ALL_SIZES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => toggleSize(s)}
                aria-pressed={p.sizes.includes(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  p.sizes.includes(s) ? 'bg-[#102B50] text-white border-[#102B50]' : 'bg-white text-[#102B50] border-gray-200 hover:bg-gray-50'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-gray-500 mt-1">
            Quitar un color o una talla quita también sus variantes. Las medidas por talla se editan en «Medidas de prendas».
          </p>
        </div>
      </div>

      {/* Variantes */}
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-editorial text-lg font-semibold text-[#102B50]">Variantes, precios y existencias</h3>
          <div className="flex gap-2">
            <button type="button" onClick={enableAll} disabled={!p.colors.length || !p.sizes.length} className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-gray-200 text-[#102B50] hover:bg-gray-50 cursor-pointer disabled:opacity-50">Activar todas</button>
            <button type="button" onClick={applyBasePrice} disabled={!p.variants.length || !(p.basePrice > 0)} className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-gray-200 text-[#102B50] hover:bg-gray-50 cursor-pointer disabled:opacity-50">Usar precio base en todas</button>
          </div>
        </div>
        <p className="text-[11px] text-gray-500">
          Cada combinación de color y talla que se vende es una variante con su precio, existencias y SKU. Las combinaciones no activadas no se ofrecen en la tienda.
        </p>
        {!p.colors.length || !p.sizes.length ? (
          <p className="text-xs text-gray-400 py-4 text-center">Agrega al menos un color y una talla.</p>
        ) : (
          <>
          <p className="sm:hidden text-[11px] text-gray-400">Desliza la tabla hacia la derecha para ver todas las columnas →</p>
          <div className="overflow-x-auto -mx-1">
            <table className="w-full text-xs border-collapse min-w-[560px]">
              <thead>
                <tr className="bg-[#FAF8F5] text-[#102B50]">
                  <th className="p-2 text-left font-semibold">Color · Talla</th>
                  <th className="p-2 text-left font-semibold">Precio (S/)</th>
                  <th className="p-2 text-left font-semibold">Existencias</th>
                  <th className="p-2 text-left font-semibold">SKU</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {p.colors.map((c) =>
                  p.sizes.map((s) => {
                    const v = findVariant(c.name, s);
                    return (
                      <tr key={`${c.name}-${s}`} className={v ? '' : 'text-gray-400'}>
                        <td className="p-2 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded-full border border-black/15" style={{ backgroundColor: c.hex }} />
                            {c.name} · <b className="font-mono">{s}</b>
                          </span>
                        </td>
                        {v ? (
                          <>
                            <td className="p-1.5">
                              <input className={input + ' !py-1 !w-24'} inputMode="decimal" defaultValue={String(v.price)} key={`p-${v.id}-${v.price}`} onBlur={(e) => setVariant(v.id, { price: numberOr(e.target.value, v.price) })} aria-label={`Precio ${c.name} ${s}`} />
                            </td>
                            <td className="p-1.5">
                              <input className={input + ' !py-1 !w-20'} inputMode="numeric" defaultValue={String(v.stock)} key={`s-${v.id}-${v.stock}`} onBlur={(e) => setVariant(v.id, { stock: numberOr(e.target.value, v.stock) })} aria-label={`Existencias ${c.name} ${s}`} />
                            </td>
                            <td className="p-1.5">
                              <input className={input + ' !py-1 font-mono !text-[11px] min-w-[150px]'} value={v.sku} onChange={(e) => setVariant(v.id, { sku: e.target.value.toUpperCase() })} aria-label={`SKU ${c.name} ${s}`} />
                            </td>
                            <td className="p-1.5 text-right">
                              <button type="button" onClick={() => removeVariant(v.id)} className="p-1.5 rounded hover:bg-red-50 text-red-600 cursor-pointer" aria-label={`Desactivar ${c.name} ${s}`} title="No ofrecer esta combinación"><X className="w-3.5 h-3.5" /></button>
                            </td>
                          </>
                        ) : (
                          <td className="p-2" colSpan={4}>
                            <button type="button" onClick={() => enableVariant(c, s)} className="text-[11px] font-semibold text-[#102B50] hover:underline cursor-pointer">+ Activar combinación</button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          </>
        )}
        <p className="text-[11px] text-gray-500">
          {p.variants.length} variantes activas · {totalStock} unidades en total.
        </p>
      </div>
    </div>
  );
};
