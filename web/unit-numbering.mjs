// How each textbook numbers its units, as versioned data. A course without an entry keeps its stored titles,
// so a course whose titles already carry the number (or whose book was not checked yet) is simply left out.
// Published unit titles are part of immutable releases and are never changed here.
export const unitNumbering = Object.freeze({
  version: 'unit-numbering-v1',
  courses: Object.freeze([
    // Physics 7, Yerevan 2023: «ԳԼՈՒԽ I» to «ԳԼՈՒԽ VI».
    Object.freeze({word: 'Գլուխ', units: Object.freeze({
      '0349ffcd-8fc9-47f2-82d1-3d5cfcb3a096': 'I',
      'beae3516-4317-4c8b-bd66-576c6f309308': 'II',
      'aa824efc-b407-5143-9c92-a894d97be972': 'III',
      '5ebe46f5-5542-5a1e-bfbd-14e4e5b784ca': 'IV',
      '502f9a3e-6b4b-51a3-bf33-16d919299364': 'V',
      '32fef232-5c51-56f0-85ec-274b9de712c6': 'VI',
    })}),
  ]),
});
