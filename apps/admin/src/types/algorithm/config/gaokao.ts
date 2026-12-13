export interface GaokaoConfigDetailVO {
  defaultDensityK: number
  defaultLineSteepness: number
  defaultRankSteepness: number
  newGaokaoLineWeight: number
  newGaokaoRankWeight: number
  oldGaokaoLineWeight: number
  oldGaokaoRankWeight: number
  weightSoftGroup: number
  weightSoftBoth: number
  yearWeights: number[]
  /** 中位位次缺失时的估算系数（0.5~1.0） */
  avgRankFallbackFactor: number | null
  /** 证据覆盖率下限（0~1），低于该值判为“数据不足” */
  minEvidenceCoverage: number | null
  /** 数据质量修正的完整度下限系数（0~1） */
  completenessFloor: number | null
  /** 数据质量收缩幅度上限（0~0.9） */
  qualityPullCap: number | null
  /** 批次线陈旧衰减系数（0.1~1） */
  lineStalenessDecay: number | null
  /** 批次线陈旧衰减下限（0~1） */
  lineStalenessFloor: number | null
  createdAt: string
}

export interface GaokaoConfigUpdateDTO {
  defaultDensityK: number
  defaultLineSteepness: number
  defaultRankSteepness: number
  newGaokaoLineWeight: number
  newGaokaoRankWeight: number
  oldGaokaoLineWeight: number
  oldGaokaoRankWeight: number
  weightSoftGroup: number
  weightSoftBoth: number
  yearWeights: number[]
  avgRankFallbackFactor: number
  minEvidenceCoverage: number
  completenessFloor: number
  qualityPullCap: number
  lineStalenessDecay: number
  lineStalenessFloor: number
}
