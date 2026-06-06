import fs from 'fs'
import path from 'path'

export type FavoritesMap = Record<string, string[]> // connectionId -> tableNames[]

export class FavoritesService {
  private filePath: string

  constructor(dataDir: string) {
    this.filePath = path.join(dataDir, 'favorites.json')
  }

  getFavorites(): FavoritesMap {
    try {
      if (!fs.existsSync(this.filePath)) return {}
      return JSON.parse(fs.readFileSync(this.filePath, 'utf-8'))
    } catch {
      return {}
    }
  }

  saveFavorites(favorites: FavoritesMap): void {
    fs.writeFileSync(this.filePath, JSON.stringify(favorites, null, 2), 'utf-8')
  }

  toggleFavorite(connectionId: string, tableName: string): FavoritesMap {
    const favorites = this.getFavorites()
    if (!favorites[connectionId]) favorites[connectionId] = []
    const idx = favorites[connectionId].indexOf(tableName)
    if (idx >= 0) {
      favorites[connectionId].splice(idx, 1)
    } else {
      favorites[connectionId].push(tableName)
    }
    this.saveFavorites(favorites)
    return favorites
  }
}
