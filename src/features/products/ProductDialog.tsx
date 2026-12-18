import { useState, type FormEvent } from 'react';
import { Alert, Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material';
import axios from 'axios';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiErrorDetails, errorMessage } from '@/features/api-client';
import type { Product, ProductInput } from '@/types/product';

interface ProductDialogProps {
  onClose: () => void;
  onCreated: (product: Product) => void;
}

export const ProductDialog = ({ onClose, onCreated }: ProductDialogProps) => {
  const [submitted, setSubmitted] = useState(false);
  const [description, setDescription] = useState('');
  const descriptions = useQuery({
    queryKey: ['product-descriptions'],
    queryFn: ({ signal }) => axios.get<string[]>('/api/product-descriptions', { signal }).then(({ data }) => data),
    staleTime: 5 * 60 * 1000,
  });

  const changeDescription = (value: string) => {
    setDescription(value);
    setSubmitted(false);
  };
  const createProduct = useMutation({
    mutationFn: (input: ProductInput) => axios.post<Product>('/api/products', input).then(({ data }) => data),
    onSuccess: (product) => onCreated(product),
  });
  const failure = apiErrorDetails(createProduct.error);
  const fieldError = (field: string) => submitted && failure?.field === field ? failure.message : undefined;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (createProduct.isPending) return;
    const entries = new FormData(event.currentTarget);
    setSubmitted(true);
    createProduct.mutate({
      model: String(entries.get('model') ?? ''),
      description,
      year: Number(entries.get('year')),
      gears: Number(entries.get('gears')),
      tags: String(entries.get('tags') ?? '').split(',').map((tag) => tag.trim()).filter(Boolean),
    });
  };

  return <Dialog open fullWidth maxWidth="sm" onClose={createProduct.isPending ? undefined : onClose}
    aria-labelledby="product-dialog-title">
    <form onSubmit={submit} onChange={() => setSubmitted(false)}>
      <DialogTitle id="product-dialog-title">Add a vehicle</DialogTitle>
      <DialogContent>
        <p className="dialog-intro">Create a new vehicle in the product catalog.</p>
        <div className="form-grid">
          <TextField name="model" label="Model" required fullWidth autoFocus error={!!fieldError('model')}
            helperText={fieldError('model')} inputProps={{ maxLength: 100 }} />
          <div>
            <Autocomplete freeSolo openOnFocus forcePopupIcon fullWidth
              inputValue={description} onInputChange={(_, value) => changeDescription(value)}
              options={descriptions.data ?? []} loading={descriptions.isPending}
              loadingText="Loading descriptions…"
              renderInput={(params) => <TextField {...params} name="description" label="Description" required
                error={!!fieldError('description')}
                helperText={fieldError('description') ?? (descriptions.isError
                  ? 'Description list is temporarily unavailable. Reopen the form to try again.'
                  : 'Choose a title from the list, or type to search. Titles come from JSONPlaceholder.')} />}
            />
          </div>
          <div className="field-pair">
            <TextField name="year" label="Model year" required type="number" error={!!fieldError('year')} helperText={fieldError('year')}
              inputProps={{ min: 1886, max: new Date().getUTCFullYear() + 1, step: 1 }} />
            <TextField name="gears" label="Gears" required type="number" error={!!fieldError('gears')} helperText={fieldError('gears')}
              inputProps={{ min: 1, max: 100, step: 1 }} />
          </div>
          <TextField name="tags" label="Tags" fullWidth error={!!fieldError('tags')}
            helperText={fieldError('tags') ?? 'Separate tags with commas.'} />
        </div>
        {submitted && createProduct.isError && !failure?.field && <Alert severity="error">
          {errorMessage(createProduct.error, 'Could not add the vehicle.')}
        </Alert>}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={onClose} disabled={createProduct.isPending}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={createProduct.isPending}>
          {createProduct.isPending ? 'Saving…' : 'Add vehicle'}
        </Button>
      </DialogActions>
    </form>
  </Dialog>;
};
