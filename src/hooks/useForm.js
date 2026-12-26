import { useState } from 'react';

/** State for a form that saves to the server and shows its field errors. */
export const useForm = (initial, save) => {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState(null);
  const [isBusy, setIsBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsBusy(true);
    setError(null);
    try {
      await save(values);
    } catch (err) {
      setError(err);
    }
    setIsBusy(false);
  };
  return { values, setValues, isBusy, errors: error?.fields || {}, message: error?.message, handleSubmit };
};
