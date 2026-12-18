import { useState } from 'react';
import { Alert, Button, LinearProgress } from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { toast } from 'sonner';
import { errorMessage } from '@/features/api-client';
import type { CatalogProduct, Product } from '@/types/product';
import { ProductDialog } from './ProductDialog';

const catalogQueryKey = ['vehicles'] as const;

export const VehiclesWorkspace = () => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const queryClient = useQueryClient();
  const catalog = useQuery({
    queryKey: catalogQueryKey,
    queryFn: ({ signal }) => axios.get<CatalogProduct[]>('/api/products', { signal }).then(({ data }) => data),
  });

  const showCreatedVehicle = async (product: Product) => {
    setDialogOpen(false);
    toast.success(`${product.model} was added to the vehicle catalog.`);
    await queryClient.cancelQueries({ queryKey: catalogQueryKey });
    queryClient.setQueryData<CatalogProduct[]>(catalogQueryKey, (previous) =>
      [product, ...(previous ?? []).filter((vehicle) => vehicle.product_id !== product.product_id)]);
    return queryClient.invalidateQueries({ queryKey: catalogQueryKey });
  };

  return <>
    <div className="page-heading">
      <div><h1>Vehicles</h1><p>Browse and add vehicles in the product catalog.</p></div>
      <Button variant="contained" startIcon={<AddRounded />} onClick={() => setDialogOpen(true)}>Add vehicle</Button>
    </div>
    <section className="panel table-panel" aria-labelledby="vehicles-title">
      <div className="panel-heading">
        <h2 id="vehicles-title">Vehicle catalog</h2>
        {catalog.data && <p>{catalog.data.length} vehicles</p>}
      </div>
      {catalog.isFetching && <LinearProgress aria-label="Loading vehicles" />}
      {catalog.isError && <Alert severity="error" action={<Button onClick={() => void catalog.refetch()}>Retry</Button>}>
        {errorMessage(catalog.error, 'Could not load vehicles.')}
      </Alert>}
      {catalog.data && <div className="table-scroll" tabIndex={0} role="region" aria-label="Vehicle catalog table">
        <table className="data-table">
          <thead><tr>{['ID', 'Model', 'Year', 'Gears', 'Description', 'Tags'].map((column) =>
            <th key={column} scope="col">{column}</th>)}</tr></thead>
          <tbody>
            {catalog.data.map((vehicle) => <tr key={vehicle.product_id}>
              <td className="order-id">#{vehicle.product_id}</td>
              <th scope="row">{vehicle.model}</th>
              <td>{vehicle.year}</td><td>{vehicle.gears}</td><td>{vehicle.description ?? '—'}</td>
              <td>{vehicle.tags.length ? <ul className="tag-list">
                {vehicle.tags.map((tag) => <li key={tag}>{tag}</li>)}
              </ul> : '—'}</td>
            </tr>)}
            {!catalog.data.length && <tr><td className="empty" colSpan={6}>No vehicles in the catalog.</td></tr>}
          </tbody>
        </table>
      </div>}
    </section>
    {dialogOpen && <ProductDialog onClose={() => setDialogOpen(false)} onCreated={showCreatedVehicle} />}
  </>;
};
