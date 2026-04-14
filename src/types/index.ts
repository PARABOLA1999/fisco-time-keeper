export interface Staff {
  id: string;
  fullName: string;
  code: string;
  gender: "MALE" | "FEMALE";
  role: "staff" | "admin";
  phone?: string;
  email?: string;
  createdAt: string;
}

export interface Job {
  id: string;
  title: string;
  description?: string;
  location: string;
  createdAt: string;
}

export interface JobAssignment {
  id: string;
  jobId: string;
  staffId: string;
  assignedAt: string;
}

export type DayOfWeek = "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday" | "Sunday";
export type JobHours = "2HRS" | "3HRS" | "4HRS" | "5HRS" | "6HRS" | "7HRS" | "8HRS" | "9HRS" | "10HRS";

export interface TimesheetEntry {
  id: string;
  staffId: string;
  fullName: string;
  placeOfWork: string;
  gender: "MALE" | "FEMALE";
  daysWorked: DayOfWeek[];
  jobHours: JobHours;
  resumptionTime: string;
  closingTime: string;
  coverShift?: string;
  totalHours: number;
  date: string; // ISO date string for the week
  createdAt: string;
}

export const WORKPLACES = [
  "AMBLER", "CLAREMONT", "OUR LADY", "HARDLAY WOOD", "ABBA CROSS",
  "ALDBOROUGH", "WARREN", "ST. MONICA", "FREEDOM", "NORTH ISLINGTON",
  "BROADWATER/WILLO", "GILLESPIE", "TOTTENHAM", "HUGH MYDD", "KATE GREEN",
  "DUNKOME", "CANOBURY", "ST. MARY MADGALENE", "ST. MARY CATHOLIC",
  "PAKEMAN", "ARCHWAY", "CBAT", "YENBURY", "ROSELEY", "WEST GROVE",
  "ST. GEORGE SCHOOL", "CHESTNUT SCHOOL", "ALEXANDRA", "ST. MARY INFANT",
  "SCHOLASTICA SCHOOL", "CHRIST CHURCH", "EMI'S HOUSE", "CHILD HILL",
  "FINSBURY COLLEGES", "ANGEL", "GAYNES", "BARN CROFT", "ST. MICHAEL",
  "LOXFORD", "HADLEY WOOD", "LA SAINTE UNION CATHOLIC", "CHAPEL MANOR"
] as const;

export const DAYS_OF_WEEK: DayOfWeek[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const JOB_HOURS_OPTIONS: JobHours[] = ["2HRS", "3HRS", "4HRS", "5HRS", "6HRS", "7HRS", "8HRS", "9HRS", "10HRS"];
