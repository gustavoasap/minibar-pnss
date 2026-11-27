import { useData } from '../context/DataProvider'

export function useCirculos() {
  const { circulos, loading, refreshCirculos } = useData()
  return { data: circulos, loading, error: null, refresh: refreshCirculos }
}
