import { useState, type FormEvent } from 'react';
import { Alert, Button, LinearProgress, TextField } from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import axios from 'axios';
import { useQuery } from '@tanstack/react-query';
import { errorMessage } from '@/features/api-client';
import type { MatchingCustomer } from '@/types/order';

export const CustomerSearch = () => {
  const [submittedQuery, setSubmittedQuery] = useState<string | null>(null);
  const search = useQuery({
    queryKey: ['customer-search', submittedQuery],
    queryFn: () => axios.get<MatchingCustomer[]>(`/api/orders/search?${submittedQuery}`).then(({ data }) => data),
    enabled: submittedQuery !== null,
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const query = new URLSearchParams();
    for (const [field, rawValue] of fields) {
      const value = String(rawValue).trim();
      if (field === 'tags') {
        value.split(',').map((tag) => tag.trim()).filter(Boolean).forEach((tag) => query.append(field, tag));
      } else if (value) {
        query.set(field, value);
      }
    }
    const queryString = query.toString();
    if (queryString === submittedQuery) void search.refetch();
    else setSubmittedQuery(queryString);
  };

  return <>
    <div className="page-heading"><div><h1>Customer search</h1><p>Find customers by vehicle details and order dates.</p></div></div>
    <section className="panel" aria-labelledby="search-title">
      <div className="panel-heading"><div><h2 id="search-title">Search filters</h2><p>Results match every filter and at least one of the selected tags.</p></div></div>
      <form className="search-form" onSubmit={submit}>
        <div className="search-grid">
          <TextField name="model" label="Model (exact match)" size="small" inputProps={{ maxLength: 100 }} />
          <TextField name="description" label="Description contains" size="small" inputProps={{ maxLength: 1000 }} />
          <TextField name="tags" label="Tags (comma-separated)" size="small" />
          <TextField name="startDate" label="From date (inclusive)" type="date" InputLabelProps={{ shrink: true }} size="small" />
          <TextField name="endDate" label="Before date (exclusive)" type="date" InputLabelProps={{ shrink: true }} size="small" />
          <TextField name="gears" label="Gears" type="number" inputProps={{ min: 1, max: 100, step: 1 }} size="small" />
        </div>
        <div className="search-actions">
          <Button type="submit" variant="contained" startIcon={<SearchRounded />}>Search</Button>
          <Button type="reset" onClick={() => setSubmittedQuery(null)}>Clear</Button>
        </div>
      </form>
      {search.isFetching && <LinearProgress aria-label="Searching orders" />}
      {search.isError && <Alert severity="error">{errorMessage(search.error, 'Could not search orders.')}</Alert>}
    </section>
    {search.data && <section className="panel table-panel" aria-labelledby="results-title">
      <div className="panel-heading"><div><h2 id="results-title">Matching customers</h2><p>{search.data.length} found</p></div></div>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Search results">
        <table className="data-table">
          <thead><tr><th scope="col">Customer</th><th scope="col">Matching order IDs</th></tr></thead>
          <tbody>{search.data.map((customer) => <tr key={customer.user_id}>
            <th scope="row">{customer.name}</th><td>{customer.order_ids.join(', ')}</td>
          </tr>)}
          {!search.data.length && <tr><td className="empty" colSpan={2}>No customers match these filters.</td></tr>}</tbody>
        </table>
      </div>
    </section>}
  </>;
};
