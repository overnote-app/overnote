// İlk kurulumda gelen "PPL" programı. Yalnızca başlangıç içeriğidir.
import { SCHEMA_VERSION, addProgram, newId, registerExercise } from "./logic.js";

const PPL = [
  {
    name: "PUSH", subtitle: "Göğüs • Ön & Yan Omuz • Arka Kol", color: "green",
    items: [
      ["Incline Dumbbell Press", 3, "8-10"],
      ["Machine Chest Press", 3, "8-12"],
      ["Cable Lateral Raise", 4, "12-15"],
      ["Pec Deck Fly", 3, "10-12"],
      ["Cable Triceps Pushdown", 3, "10-12"],
      ["Overhead Cable Triceps Extension", 3, "10-12"],
    ],
  },
  {
    name: "PULL", subtitle: "Sırt • Arka Omuz • Biceps • Ön Kol", color: "blue",
    items: [
      ["Lat Pulldown", 3, "8-12"],
      ["Chest Supported Row", 3, "8-10"],
      ["Seated Cable Row", 3, "10-12"],
      ["Rear Delt Machine Fly", 3, "12-15"],
      ["Dumbbell / EZ-Bar Curl", 3, "8-12"],
      ["Cable Wrist Curl / Forearm Curl", 3, "12-15"],
    ],
  },
  {
    name: "LEGS", subtitle: "Quadriceps • Hamstring • Kalça • Kalf", color: "yellow",
    items: [
      ["Hack Squat", 3, "6-10"],
      ["Romanian Deadlift", 3, "8-10"],
      ["Seated Leg Curl", 3, "10-12"],
      ["Leg Extension", 3, "12-15"],
      ["Standing Calf Raise", 4, "12-15"],
    ],
  },
];

/** Hazır PPL paketleri. Adı zaten bilinen hareketler mevcut kimliğini korur. data.exercises değişir. */
export function createPplPackages(data, draft = null) {
  return PPL.map(({ items, ...info }) => ({
    id: newId(),
    ...info,
    items: items.map(([name, targetSets, targetReps]) =>
      ({ exerciseId: registerExercise(data, draft, name), targetSets, targetReps, note: "" })),
  }));
}

export function createInitialData() {
  const data = {
    meta: { schemaVersion: SCHEMA_VERSION },
    exercises: {},
    programs: [],
    activeProgramId: "",
    workouts: [],
  };
  addProgram(data, "PPL", createPplPackages(data));
  return data;
}
