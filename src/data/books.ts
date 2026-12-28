import data from "./books.json";

export interface Chapter {
  title: string;
  body: string;
}

export interface Book {
  id: number;
  title: string;
  author: string;
  year: number;
  category: string;
  summary: string;
  chapters: Chapter[];
}

export const BOOKS: Book[] = data as Book[];
