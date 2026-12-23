import type { Dispatch, SetStateAction } from 'react'
import type { Esquemas } from '../api/cliente'
import { Campo } from './Campo'

const EXTENSIONES = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx']
const MAX_ARCHIVO = 10 * 1024 * 1024

/** Elige archivos nuevos y permite quitar los ya guardados. Con `uno`, el nuevo reemplaza al anterior. */
export function Adjuntos(p: {
  titulo: string
  uno?: boolean
  error?: string
  marcar: (mensaje?: string) => void
  guardados: NonNullable<Esquemas['Solicitud']['documentos']>
  alQuitar: (id: number) => void
  nuevos: File[]
  setNuevos: Dispatch<SetStateAction<File[]>>
}) {
  function elegir(lista: FileList | null) {
    const archivos = [...(lista ?? [])]
    const malos = archivos.flatMap((a) =>
      !EXTENSIONES.some((x) => a.name.toLowerCase().endsWith(x)) ? `${a.name}: solo se aceptan PDF, imágenes y archivos de Office.`
      : a.size > MAX_ARCHIVO ? `${a.name}: pesa más de 10 MB.`
      : [])
    p.marcar(malos.join(' '))
    const buenos = archivos.filter((a) => !malos.some((m) => m.startsWith(`${a.name}:`)))
    if (buenos.length) p.setNuevos((n) => (p.uno ? buenos : [...n, ...buenos]))
  }
  const guardados = p.uno && p.nuevos.length ? [] : p.guardados
  return (
    <div className="full">
      <Campo titulo={p.titulo} error={p.error} ayuda="PDF, imágenes u Office; hasta 10 MB cada uno.">
        {(a) => (
          <span className="drop">
            <input
              {...a}
              type="file"
              multiple={!p.uno}
              accept={EXTENSIONES.join()}
              onChange={(e) => {
                elegir(e.target.files)
                e.target.value = ''
              }}
            />
          </span>
        )}
      </Campo>
      <ul className="archivos" aria-label="Archivos adjuntos">
        {guardados.map((d) => (
          <Archivo key={d.id} nombre={d.nombre!} alQuitar={() => p.alQuitar(d.id!)} />
        ))}
        {p.nuevos.map((a, i) => (
          <Archivo key={`${a.name}-${i}`} nombre={a.name} alQuitar={() => p.setNuevos((n) => n.filter((x) => x !== a))} />
        ))}
      </ul>
    </div>
  )
}

const Archivo = ({ nombre, alQuitar }: { nombre: string; alQuitar: () => void }) => (
  <li className="file">
    <span>{nombre}</span>
    <button type="button" className="btn small" aria-label={`Quitar ${nombre}`} onClick={alQuitar}>
      Quitar
    </button>
  </li>
)
