import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Alert, Button } from '@mui/material';

interface ViewErrorBoundaryProps {
  viewName: string;
  children: ReactNode;
}

export class ViewErrorBoundary extends Component<ViewErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError = () => ({ failed: true });

  componentDidCatch = (error: Error, errorInfo: ErrorInfo) => {
    console.error(`Unexpected error in the ${this.props.viewName} view`, error, errorInfo);
  };

  retry = () => this.setState({ failed: false });

  render = () => {
    if (!this.state.failed) return this.props.children;
    return (
      <Alert severity="error" action={<Button color="inherit" onClick={this.retry}>Retry</Button>}>
        {this.props.viewName} could not be displayed. Try again or open another section.
      </Alert>
    );
  };
}
