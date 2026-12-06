import { describe, expect, it } from '@jest/globals';
import { Pagination } from 'nestjs-typeorm-paginate';
import { PaginationParser } from './pagination.parser';

describe('PaginationParser', () => {
  it('traduce el formato de nestjs-typeorm-paginate al formato de la API', () => {
    const page = new Pagination(['a', 'b'], {
      currentPage: 2,
      itemsPerPage: 2,
      itemCount: 2,
      totalItems: 7,
      totalPages: 4,
    });

    const parsed = new PaginationParser(page);

    expect(parsed.data).toEqual(['a', 'b']);
    expect(parsed.pagination).toEqual({
      page: 2,
      pageSize: 2,
      pageCount: 4,
      total: 7,
    });
  });

  it('usa 0 cuando el paginador no informa totales', () => {
    const parsed = new PaginationParser(
      new Pagination([], { currentPage: 1, itemsPerPage: 10, itemCount: 0 }),
    );

    expect(parsed.pagination).toEqual({
      page: 1,
      pageSize: 10,
      pageCount: 0,
      total: 0,
    });
  });
});
