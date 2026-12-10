/**
 * MIRIZ v7 — Información técnica del visor 3D (solo Portal administrativo).
 * Trasladada sin cambios de contenido desde el Probador 3D (FittingRoomTeaser.tsx v6):
 * mallas, materiales, esqueleto, cadenas de brazos, almacenamiento y prendas.
 */
import React, { useState } from 'react';
import { Info, ChevronDown, ChevronUp, Layers, UserCheck } from 'lucide-react';
import type { ModelStats } from '../ThreeCanvasViewer';

interface ViewerTechInfoProps {
  modelStats: ModelStats | null;
  defaultOpen?: boolean;
}

export const ViewerTechInfo: React.FC<ViewerTechInfoProps> = ({ modelStats, defaultOpen = false }) => {
  const [open, setOpen] = useState<boolean>(defaultOpen);
  return (
    <div className="border border-[#E9E9EC] rounded-xl overflow-hidden bg-white">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full px-4 py-3 bg-[#FAF8F5] text-left flex items-center justify-between text-xs font-semibold text-[#102B50] hover:bg-gray-100/80 transition-colors"
      >
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 text-[#102B50]" />
          <span>Información técnica del visor</span>
          <span className="text-[10px] font-medium uppercase tracking-wider text-gray-500 bg-white border border-gray-200 rounded px-1.5 py-0.5">Solo administración</span>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-gray-500" />
        ) : (
          <ChevronDown className="w-4 h-4 text-gray-500" />
        )}
      </button>

      {open && (
        <div className="p-4 space-y-3 text-xs text-gray-600 bg-white border-t border-[#E9E9EC] leading-relaxed">
          {modelStats ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 bg-[#FAF8F5] rounded-lg border border-gray-200 space-y-1">
                <div className="font-semibold text-[#102B50] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Mallas y Geometría</span>
                </div>
                <p>· Archivo activo: <strong>{modelStats.name}</strong></p>
                <p>· Mallas totales: <strong>{modelStats.meshCount}</strong></p>
                <p>· Mallas con skinning: <strong>{modelStats.skinnedMeshCount}</strong> (Camiseta, torso y cuerpo)</p>
                <p>· Vértices procesados: <strong>{modelStats.vertexCount.toLocaleString()}</strong></p>
                <p>· Altura estimada: <strong>{modelStats.heightUnits} m</strong></p>
                {modelStats.meshesInfo && modelStats.meshesInfo.length > 0 && (
                  <div className="pt-2 border-t border-gray-200 text-[11px] text-gray-500 space-y-1.5">
                    <div className="flex items-center justify-between text-gray-700 font-medium">
                      <span>Mallas y Materiales Identificados:</span>
                      <span className="text-[10px] bg-emerald-50 text-emerald-800 px-1.5 py-0.5 rounded border border-emerald-200">
                        Independientes
                      </span>
                    </div>
                    <div className="max-h-36 overflow-y-auto space-y-1 pr-1 font-mono text-[10px]">
                      {modelStats.meshesInfo.map((m, idx) => {
                        const roleBadge = 
                          m.role === 'skin' ? 'bg-amber-100 text-amber-900 border-amber-300' :
                          m.role === 'hair' ? 'bg-purple-100 text-purple-900 border-purple-300' :
                          m.role === 'garment' ? 'bg-blue-100 text-blue-900 border-blue-300' :
                          m.role === 'facial_detail' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' :
                          'bg-gray-100 text-gray-700 border-gray-300';

                        const roleLabel =
                          m.role === 'skin' ? 'Piel' :
                          m.role === 'hair' ? 'Cabello' :
                          m.role === 'garment' ? 'Prenda' :
                          m.role === 'facial_detail' ? 'Ojos/Detalle' :
                          'Otro';

                        return (
                          <div key={idx} className="flex items-center justify-between p-1 bg-white rounded border border-gray-100">
                            <div className="truncate max-w-[150px]">
                              <span className="font-semibold text-gray-700">{m.name}</span>
                              {m.materialNames && m.materialNames.length > 0 && (
                                <span className="text-gray-400 block text-[9px]">
                                  mat: {m.materialNames.join(', ')}
                                </span>
                              )}
                            </div>
                            <span className={`px-1.5 py-0.5 rounded text-[9px] border font-sans font-medium flex-shrink-0 ${roleBadge}`}>
                              {roleLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-3 bg-[#FAF8F5] rounded-lg border border-gray-200 space-y-1">
                <div className="font-semibold text-[#102B50] flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Diagnóstico del Esqueleto</span>
                </div>
                <p>
                  · Esqueleto: <strong>{modelStats.hasSkeleton ? 'Detectado' : 'Sin esqueleto'}</strong>
                </p>
                <p>· Total de huesos: <strong>{modelStats.boneCount}</strong></p>
                <p>
                  · Brazos superiores (Húmero): <strong>
                    {modelStats.armChains?.leftArm || modelStats.armBoneNames.left || '-'} / {modelStats.armChains?.rightArm || modelStats.armBoneNames.right || '-'}
                  </strong>
                </p>
                <p>
                  · Hombros / Clavículas: <strong>
                    {modelStats.armChains?.leftShoulder || '-'} / {modelStats.armChains?.rightShoulder || '-'}
                  </strong>
                </p>
                <p>
                  · Antebrazos / Codos: <strong>
                    {modelStats.armChains?.leftForeArm || '-'} / {modelStats.armChains?.rightForeArm || '-'}
                  </strong>
                </p>
                <p>
                  · Manos / Muñecas: <strong>
                    {modelStats.armChains?.leftHand || '-'} / {modelStats.armChains?.rightHand || '-'}
                  </strong>
                </p>
                <p className="pt-1 border-t border-gray-200 text-[11px] text-emerald-700 font-medium">
                  ✓ Postura natural A-pose aplicada automáticamente a huesos y mallas vinculadas.
                </p>
                <p className="text-[11px] text-emerald-700 font-medium">
                  ✓ Tono de piel calibrado contra textura base (sin saturación rojiza artificial).
                </p>
                <p className="text-[11px] text-emerald-700 font-medium">
                  ✓ Color de cabello con modulación PBR por luminancia (conserva relieve y filamentos).
                </p>
              </div>

              <div className="sm:col-span-2 p-3 bg-gray-50 rounded-lg border border-gray-200 space-y-1 text-[11px] text-gray-500">
                <p>
                  <strong>Almacenamiento:</strong> Guardado persistente en el navegador mediante <code>IndexedDB (miriz_3d_db)</code> sin saturar Cloud Firestore con binarios.
                </p>
                <p>
                  <strong>Arquitectura de prendas 3D:</strong>{' '}
                  {(modelStats.garmentMeshCount ?? 0) > 0
                    ? `La ropa del avatar (${modelStats.garmentMeshCount} malla/s) toma el color elegido de la prenda seleccionada. La forma todavía es la camiseta base del modelo.`
                    : 'Este modelo no tiene la ropa como malla separada, por lo que aún no puede tomar el color de la prenda. La prenda del panel derecho es la referencia comercial.'}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-gray-500 italic">
              Carga un archivo <code>model.glb</code> para visualizar el informe de geometría, rigging y esqueleto del modelo.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
