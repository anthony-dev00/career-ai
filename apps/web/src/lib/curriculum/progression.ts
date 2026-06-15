export type ProgressionUnitGate = {
  name: string;
  allLessonsCompleted: boolean;
  hasPassedRequiredTests: boolean;
};

export function isUnitPassedForProgression(unit: ProgressionUnitGate): boolean {
  return unit.allLessonsCompleted && unit.hasPassedRequiredTests;
}

export function isUnitUnlockedFromGates(
  unitIndex: number,
  units: ProgressionUnitGate[],
): boolean {
  if (
    !Number.isInteger(unitIndex) ||
    unitIndex < 0 ||
    unitIndex >= units.length
  ) {
    return false;
  }

  if (unitIndex === 0) return true;

  return isUnitPassedForProgression(units[unitIndex - 1]);
}

export function getCurrentUnitNameFromGates(
  units: ProgressionUnitGate[],
): string {
  if (units.length === 0) {
    return "";
  }

  let previousUnitPassed = true;
  let lastUnlockedUnitName = units[0]?.name ?? "";

  for (let index = 0; index < units.length; index += 1) {
    const unit = units[index];
    const isUnlocked = index === 0 || previousUnitPassed;

    if (isUnlocked) {
      lastUnlockedUnitName = unit.name;
    }

    if (isUnlocked && !isUnitPassedForProgression(unit)) {
      return unit.name;
    }

    if (isUnlocked) {
      previousUnitPassed = isUnitPassedForProgression(unit);
    }
  }

  return lastUnlockedUnitName;
}
