import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import Input from '../ui/Input';

export interface Column<T> {
  header: string;
  accessor: keyof T | ((row: T) => React.ReactNode);
  sortable?: boolean;
}

export interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  searchPlaceholder?: string;
  searchKey?: keyof T;
  rowsPerPage?: number;
}

export function DataTable<T extends { id: string | number; status?: string }>({
  data,
  columns,
  searchPlaceholder = 'Search...',
  searchKey,
  rowsPerPage = 10,
}: DataTableProps<T>) {
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const [status,setStatus]=useState('');
  const statuses=Array.from(new Set(data.flatMap(item=>item.status?[item.status]:[]))).sort();
  React.useEffect(()=>{
    if (status && !data.some(item=>item.status===status)) setStatus('');
  },[data,status]);
  // Search logic
  const filteredData = data.filter((row) => {
    if (status && row.status!==status) return false;
    if (!searchQuery || !searchKey) return true;
    const value = row[searchKey];
    if (value === undefined || value === null) return false;
    return String(value).toLowerCase().includes(searchQuery.toLowerCase());
  });

  const [sort,setSort]=useState<{key:keyof T,ascending:boolean}>();
  if(sort)filteredData.sort((a,b)=>(sort.ascending?1:-1)*String(a[sort.key]??'').localeCompare(String(b[sort.key]??''),'en-IN',{numeric:true,sensitivity:'base'}));
  // Pagination logic
  const totalPages = Math.max(1, Math.ceil(filteredData.length / rowsPerPage));
  const page=Math.min(currentPage,totalPages);
  React.useEffect(()=>{if(currentPage!==page)setCurrentPage(page)},[page,currentPage]);
  const startIndex = (page - 1) * rowsPerPage;
  const paginatedData = filteredData.slice(startIndex, startIndex + rowsPerPage);

  const handlePrevPage = () => {
    if (currentPage > 1) setCurrentPage(currentPage - 1);
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) setCurrentPage(currentPage + 1);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Search Header */}
      {searchKey && (
        <div className="max-w-xs">
          <Input
            type="text"
            aria-label={searchPlaceholder} placeholder={searchPlaceholder}
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            iconLeft={<Search className="h-4 w-4" />}
          />
        </div>
      )}

      {statuses.length>0 && <select aria-label="Filter by status" value={status}
        className="w-full max-w-xs rounded-xl border border-slate-200 p-2 text-sm dark:bg-slate-900"
        onChange={e=>{setStatus(e.target.value);setCurrentPage(1)}}>
        <option value="">All statuses</option>
        {statuses.map(value=><option key={value} value={value}>{value.replace(/_/g,' ')}</option>)}
      </select>}
      {/* Table Container */}
      <div className="w-full overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 shadow-sm">
        <table className="w-full border-collapse text-left text-sm text-slate-500 dark:text-slate-400">
          <thead className="bg-slate-50/50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            <tr>
              {columns.map((col, index) => (
                <th key={index} className="px-6 py-4 font-semibold">
                  {typeof col.accessor==='function' || col.sortable===false ? col.header :
                    <button type="button" onClick={()=>{
                      const key=col.accessor as keyof T;
                      setSort({key,ascending:sort?.key!==key || !sort.ascending});
                      setCurrentPage(1);
                    }}>{col.header} {sort?.key===col.accessor?(sort.ascending?'↑':'↓'):'↕'}</button>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {paginatedData.length > 0 ? (
              paginatedData.map((row) => (
                <tr key={row.id} className="table-row-hover text-slate-700 dark:text-slate-300">
                  {columns.map((col, colIdx) => {
                    const value =
                      typeof col.accessor === 'function'
                        ? col.accessor(row)
                        : (row[col.accessor] as React.ReactNode);
                    return (
                      <td key={colIdx} className="px-6 py-4 whitespace-nowrap">
                        {value}
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length} className="px-6 py-8 text-center text-slate-400">
                  No data found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span>
            Showing {startIndex + 1} to {Math.min(startIndex + rowsPerPage, filteredData.length)} of{' '}
            {filteredData.length} records
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrevPage}
              aria-label="Previous page" disabled={page === 1}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850 disabled:opacity-40 transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              onClick={handleNextPage}
              aria-label="Next page" disabled={page === totalPages}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-855 disabled:opacity-40 transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default DataTable;
