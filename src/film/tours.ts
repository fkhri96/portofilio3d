import { PROFILE, projectAt, type Project, type ProjectPlace, type ProjectShot } from '../data/profile'

/** The places whose building can be walked round, by the segment that tells about it */
export type TourPlace = ProjectPlace | 'boyolali'

/** One thing to explain: the name on the building, and what the panel says about it */
export interface TourStop {
  name: string
  title: string
  text: string
  detail?: string
  shot?: ProjectShot
}

export interface Tour {
  title: string
  stops: readonly TourStop[]
  project?: Project
}

const LAYER_NAMES = { ui: 'Desain UI', database: 'Database', backend: 'Backend', frontend: 'Frontend', deploy: 'Deploy' } as const

const built = (place: ProjectPlace): Tour => {
  const project = projectAt(place)
  return { title: project.title, project, stops: (project.layers ?? []).map((l) => ({ name: LAYER_NAMES[l.id], title: l.name, text: l.text, detail: l.detail })) }
}

/** The game has no stages to build; its tour goes through the pictures of its map */
const island = (): Tour => {
  const project = projectAt('worldRoblox')
  const [map, falls, plaza, forge] = project.shots ?? []
  return {
    title: project.title,
    project,
    stops: [
      { name: 'Map', title: 'Starter Island', text: 'Pulau awal dengan gunung air terjun, sungai berjembatan, plaza tengah, pelabuhan, dan zona gali berlapis.', detail: 'Saya ikut membangun map-nya.', shot: map },
      { name: 'Air terjun', title: 'Air terjun dan jembatan', text: 'Landmark yang terlihat dari jauh, supaya pemain mudah mencari arah.', shot: falls },
      { name: 'Gudang Supri', title: 'Plaza tengah', text: 'Tempat Gudang Supri dan Captain Finn. Di gudang pemain menitip barang, mengambilnya, dan melakukan upgrade.', shot: plaza },
      { name: 'Bengkel Garo', title: 'Bengkel Garo', text: 'Bengkel di pulau awal, difoto saat zona gali sedang disegel.', shot: forge },
    ],
  }
}

const life = (): Tour => {
  const [birth] = PROFILE.boyolaliNotes
  const school = [...PROFILE.education].reverse()
  return {
    title: 'Perjalanan sekolah saya',
    stops: [{ name: 'Lahir di Bekasi', title: 'Lahir di Bekasi', text: birth.desc }, ...school.map((s) => ({ name: s.title, title: s.title, text: s.detail }))],
  }
}

export const TOURS: Record<TourPlace, Tour> = {
  worldWeb: built('worldWeb'),
  worldAi: built('worldAi'),
  kelok9: built('kelok9'),
  worldRoblox: island(),
  boyolali: life(),
}
