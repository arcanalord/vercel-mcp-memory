export interface MemoryAccess {
  ownerId: string;
  scopeId: string;
}

export interface Memory {
  id: string;
  scopeId: string;
  content: string;
  category: string | null;
  metadata: Record<string, unknown>;
  sourceRef: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemorySearchResult extends Memory {
  similarity: number;
}

export interface AddMemoryInput {
  category?: string;
  metadata?: Record<string, unknown>;
  sourceRef?: string;
}

export interface SearchMemoryOptions {
  category?: string;
  limit?: number;
  threshold?: number;
}

export interface ListMemoriesOptions {
  category?: string;
  limit?: number;
  offset?: number;
}

export interface MemoryStats {
  totalMemories: number;
  totalCategories: number;
  oldestMemory: Date | null;
  newestMemory: Date | null;
}

export interface MemoryRepository {
  addMemory(access: MemoryAccess, content: string, input?: AddMemoryInput): Promise<Memory>;
  searchMemories(access: MemoryAccess, query: string, options?: SearchMemoryOptions): Promise<MemorySearchResult[]>;
  listMemories(access: MemoryAccess, options?: ListMemoriesOptions): Promise<Memory[]>;
  deleteMemory(access: MemoryAccess, id: string): Promise<boolean>;
  getMemoryStats(access: MemoryAccess): Promise<MemoryStats>;
}

