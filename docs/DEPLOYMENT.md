# Deployment to GitHub Pages

The site is a static web application and is deployed by GitHub Actions.

## One-time repository setting
A repository owner must enable Pages once because GitHub does not allow this workflow integration to create the Pages site automatically.

1. Open the repository **Settings**.
2. Open **Pages** in the sidebar.
3. Under **Build and deployment**, choose **GitHub Actions** as the source.
4. Save the setting.

After this one-time step, pushes to `main` automatically run the deployment workflow. The workflow uses the repository's Pages and OIDC permissions to publish the static site.

## Verify deployment
- Open the **Actions** tab and select **Deploy DroidOps Web**.
- Wait for the Deploy step to succeed.
- Open the URL shown in the workflow's `github-pages` environment.

## Troubleshooting
If Configure Pages reports that the Pages site is not found, verify the one-time setting above. If it reports a permissions error, verify that repository Actions permissions allow the workflow to request the Pages deployment permissions.
