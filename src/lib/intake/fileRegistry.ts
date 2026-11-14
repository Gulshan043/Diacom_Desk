/**
 * Holds the File objects behind loaded instances.
 *
 * Files stay out of React/Zustand state: state holds plain metadata and a
 * `fileId`, and the rendering layer asks this registry for the File when it
 * needs pixel data. A File is a handle to data on disk, so keeping it here
 * does not load the file into memory.
 */
const files = new Map<string, File>();
let nextId = 1;

export const fileRegistry = {
  register(file: File): string {
    const id = `file-${nextId++}`;
    files.set(id, file);
    return id;
  },

  get(id: string): File | undefined {
    return files.get(id);
  },

  remove(id: string): void {
    files.delete(id);
  },

  clear(): void {
    files.clear();
  },

  get size(): number {
    return files.size;
  },
};
