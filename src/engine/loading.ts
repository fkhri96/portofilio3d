import * as THREE from 'three'

let highest = 0

/** Share of requested 3D files that have arrived. New requests never push the number back. */
export function trackLoading() {
  highest = 0
  THREE.DefaultLoadingManager.onProgress = (_url, loaded, total) => {
    highest = Math.max(highest, total > 0 ? loaded / total : 0)
  }
}

export const loadedShare = () => highest
