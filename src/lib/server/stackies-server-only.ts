import { createClient } from '../supabase/server';

export interface ServerPageResult<T> {
  rows: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

/**
 * stackiesServerOnly:
 * Standard server-only data helpers for paginated logs (audit_logs),
 * RPC-computed reports, and server-enforced permissions/billing.
 */
export const stackiesServerOnly = {
  /**
   * Cursor-paginated query scoped to organization_id (e.g., audit_logs).
   */
  async fetchPaginated<T>(params: {
    table: string;
    organizationId: string;
    select: string;
    orderColumn?: string;
    cursor?: string | null;
    pageSize?: number;
  }): Promise<ServerPageResult<T>> {
    const supabase = await createClient();
    const orderCol = params.orderColumn || 'created_at';
    const limit = Math.min(Math.max(params.pageSize || 50, 1), 100);

    let query = supabase
      .from(params.table)
      .select(params.select)
      .eq('organization_id', params.organizationId)
      .order(orderCol, { ascending: false })
      .limit(limit + 1);

    if (params.cursor) {
      query = query.lt(orderCol, params.cursor);
    }

    const { data, error } = await query;
    if (error || !data) {
      return { rows: [], nextCursor: null, hasMore: false };
    }

    const hasMore = data.length > limit;
    const rows = (hasMore ? data.slice(0, limit) : data) as T[];
    const lastRow = rows[rows.length - 1] as Record<string, unknown> | undefined;
    const nextCursor = hasMore && lastRow && typeof lastRow[orderCol] === 'string'
      ? (lastRow[orderCol] as string)
      : null;

    return { rows, nextCursor, hasMore };
  },

  /**
   * Execute a server-side Supabase RPC (e.g., multi-month report summaries).
   */
  async callRpc<T>(fnName: string, args: Record<string, unknown>): Promise<T | null> {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc(fnName, args);
    if (error) return null;
    return data as T;
  },
};
